// In-memory collection that stands in for a real MongoDB collection.
//
// This runs only when the driver choice in database.js picks the mock: in an
// environment where no MongoDB binary can run (StackBlitz / WebContainers use
// a browser, not a real machine) instead of downloading one. Mongoose keeps
// every model, validation rule, hook and populate; only the object Mongoose
// writes to changes. Queries, filters and aggregations are evaluated with
// mingo, a pure-JavaScript MongoDB query language engine.
//
// Data lives in plain arrays, per collection, for the life of the process.
// Nothing is written to disk and nothing survives a restart.

import mongoose from "mongoose";
import { Query, aggregate as mingoAggregate, update as mingoUpdate } from "mingo";

const ObjectId = mongoose.Types.ObjectId;

// One store per collection name, shared by every model that uses it.
const stores = new Map();

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

// Mongoose hands the collection plain objects whose ids and dates are already
// cast. ObjectIds keep their identity for grouping, but filters may arrive as
// strings (an id from a request, or a "$_id" built by a pipeline). Compare on
// the string form whenever both sides look like ids, and on the time form for
// dates, so the two shapes match as MongoDB would match them.
const isObjectIdLike = (v) =>
  v instanceof ObjectId || (typeof v === "string" && /^[a-f0-9]{24}$/i.test(v));

const sameValue = (a, b) => {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  return false;
};

const compareValues = (a, b) => {
  if (sameValue(a, b)) return 0;
  const av = a instanceof Date ? a.getTime() : a instanceof ObjectId ? String(a) : a;
  const bv = b instanceof Date ? b.getTime() : b instanceof ObjectId ? String(b) : b;
  if (av === undefined || av === null) return -1;
  if (bv === undefined || bv === null) return 1;
  return av < bv ? -1 : 1;
};

// Read a dotted path ("assignments.employee") from a stored document.
const getPath = (doc, path) => {
  let current = doc;
  for (const part of path.split(".")) {
    if (current == null) return undefined;
    current = current[part];
  }
  return current;
};

const setPath = (doc, path, value) => {
  const parts = path.split(".");
  let current = doc;
  for (let i = 0; i < parts.length - 1; i++) {
    if (current[parts[i]] == null || typeof current[parts[i]] !== "object") current[parts[i]] = {};
    current = current[parts[i]];
  }
  if (value === undefined) delete current[parts[parts.length - 1]];
  else current[parts[parts.length - 1]] = value;
};

// ---------------------------------------------------------------------------
// Filter matching. Mongoose has already cast the filter against the schema,
// so dates arrive as dates and ids as ObjectIds. A stored value may still be
// an ObjectId where the filter holds a string, so id-like pairs compare as
// strings and dates compare by time.
// ---------------------------------------------------------------------------

const matchesCondition = (actual, condition) => {
  if (
    condition != null &&
    typeof condition === "object" &&
    !(condition instanceof Date) &&
    !(condition instanceof ObjectId) &&
    !Array.isArray(condition) &&
    Object.keys(condition).some((k) => k.startsWith("$"))
  ) {
    return Object.entries(condition).every(([op, expected]) => {
      switch (op) {
        case "$eq":
          return Array.isArray(actual)
            ? actual.some((v) => sameValue(v, expected))
            : sameValue(actual, expected);
        case "$ne":
          return Array.isArray(actual)
            ? !actual.some((v) => sameValue(v, expected))
            : !sameValue(actual, expected);
        case "$gt":
          return compareValues(actual, expected) > 0;
        case "$gte":
          return compareValues(actual, expected) >= 0;
        case "$lt":
          return actual === undefined ? false : compareValues(actual, expected) < 0;
        case "$lte":
          return actual === undefined ? false : compareValues(actual, expected) <= 0;
        case "$in":
          return Array.isArray(actual)
            ? actual.some((v) => expected.some((e) => sameValue(v, e)))
            : expected.some((e) => sameValue(actual, e));
        case "$nin":
          return Array.isArray(actual)
            ? !actual.some((v) => expected.some((e) => sameValue(v, e)))
            : !expected.some((e) => sameValue(actual, e));
        case "$exists":
          return expected ? actual !== undefined : actual === undefined;
        case "$size":
          return Array.isArray(actual) && actual.length === expected;
        case "$elemMatch":
          return (
            Array.isArray(actual) &&
            actual.some(
              (el) =>
                el != null &&
                typeof el === "object" &&
                Object.entries(expected).every(([path, cond]) =>
                  matchesCondition(el[path], cond)
                )
            )
          );
        case "$regex": {
          const re = expected instanceof RegExp ? expected : new RegExp(expected, condition.$options || "");
          return typeof actual === "string" && re.test(actual);
        }
        case "$options":
          return true;
        case "$not":
          return !matchesCondition(actual, expected);
        default:
          // An operator this mock does not cover yet. Say no match rather than
          // pretend the row matched, so the gap shows up in testing.
          return false;
      }
    });
  }
  if (Array.isArray(actual)) return actual.some((v) => sameValue(v, condition));
  return sameValue(actual, condition);
};

const matchesFilter = (doc, filter = {}) =>
  Object.entries(filter).every(([key, condition]) => {
    if (key === "$and") return condition.every((sub) => matchesFilter(doc, sub));
    if (key === "$or") return condition.some((sub) => matchesFilter(doc, sub));
    if (key === "$nor") return !condition.some((sub) => matchesFilter(doc, sub));
    return matchesCondition(getPath(doc, key), condition);
  });

// ---------------------------------------------------------------------------
// Projection. Mongoose sends either an inclusion list ("name email") style
// list of 1s or an exclusion ("-passwordHash") style list of 0s, plus _id.
// ---------------------------------------------------------------------------

const projectDoc = (doc, projection) => {
  if (!projection || !Object.keys(projection).length) return { ...doc };
  const keys = Object.keys(projection);
  const inclusion = keys.some((k) => k !== "_id" && projection[k]);
  const out = {};
  if (inclusion) {
    for (const k of keys) if (projection[k] && k in doc) out[k] = doc[k];
    if (projection._id !== 0 && "_id" in doc && !("_id" in out)) out._id = doc._id;
    return out;
  }
  for (const k of Object.keys(doc)) if (projection[k] !== 0) out[k] = doc[k];
  return out;
};

// ---------------------------------------------------------------------------
// Updates. mingo handles the operator language ($set, $unset, $inc, $push,
// $addToSet, $pull, $min, $max, dot paths). It has no $setOnInsert, and its
// upsert does not take filter equality fields, so upserts are built here.
// ---------------------------------------------------------------------------

const OPERATOR_KEYS = new Set(["$set", "$unset", "$inc", "$push", "$addToSet", "$pull", "$pullAll", "$min", "$max", "$rename", "$mul"]);

const isOperatorUpdate = (update) =>
  update != null && typeof update === "object" && Object.keys(update).some((k) => k.startsWith("$"));

const applyUpdate = (doc, update) => {
  if (isOperatorUpdate(update)) {
    const { $setOnInsert, ...rest } = update;
    mingoUpdate(doc, rest);
    return;
  }
  // A plain object replaces the document's fields (Mongoose sends this shape
  // for findByIdAndUpdate without operators).
  for (const [k, v] of Object.entries(update || {})) setPath(doc, k, v);
};

const sameDoc = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Equality fields from a filter, used to seed an upserted document.
const filterEqualityFields = (filter = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(filter)) {
    if (k.startsWith("$")) continue;
    if (v != null && typeof v === "object" && !(v instanceof Date) && !(v instanceof ObjectId) && !Array.isArray(v)) {
      if (v.$eq !== undefined) out[k] = v.$eq;
      continue;
    }
    out[k] = v;
  }
  return out;
};

const updateResult = (matched, modified, upsertedId) => ({
  acknowledged: true,
  matchedCount: matched,
  modifiedCount: modified,
  upsertedCount: upsertedId ? 1 : 0,
  upsertedId: upsertedId || null,
});

// ---------------------------------------------------------------------------
// Cursor. Mongoose calls find(), reads toArray(), and may chain sort/limit/
// skip/project. The driver cursor is also async-iterable.
// ---------------------------------------------------------------------------

class MockCursor {
  constructor(docs) {
    this._docs = docs;
    this._sortSpec = null;
    this._skip = 0;
    this._limit = null;
    this._projection = null;
  }

  sort(spec) {
    if (spec && typeof spec === "object") this._sortSpec = spec;
    return this;
  }

  limit(n) {
    if (typeof n === "number" && n > 0) this._limit = n;
    return this;
  }

  skip(n) {
    if (typeof n === "number" && n > 0) this._skip = n;
    return this;
  }

  project(projection) {
    if (projection && typeof projection === "object") this._projection = projection;
    return this;
  }

  batchSize() {
    return this;
  }

  async toArray() {
    let docs = this._docs;
    if (this._sortSpec) {
      const entries = Object.entries(this._sortSpec);
      docs = [...docs].sort((a, b) => {
        for (const [path, dir] of entries) {
          const c = compareValues(getPath(a, path), getPath(b, path));
          if (c !== 0) return dir < 0 ? -c : c;
        }
        return 0;
      });
    }
    if (this._skip) docs = docs.slice(this._skip);
    if (this._limit != null) docs = docs.slice(0, this._limit);
    return docs.map((d) => (this._projection ? projectDoc(d, this._projection) : { ...d }));
  }

  async explain() {
    return { ok: 1, mock: true };
  }

  map(fn) {
    return { toArray: async () => (await this.toArray()).map(fn) };
  }

  [Symbol.asyncIterator]() {
    let index = 0;
    let docsPromise = null;
    return {
      next: async () => {
        if (!docsPromise) docsPromise = this.toArray();
        const docs = await docsPromise;
        return index < docs.length
          ? { value: docs[index++], done: false }
          : { value: undefined, done: true };
      },
    };
  }
}

// ---------------------------------------------------------------------------
// The collection Mongoose talks to. Methods mirror the driver surface the app
// uses: find, findOne, insertOne, insertMany, updateOne, updateMany,
// replaceOne, deleteOne, deleteMany, countDocuments, distinct, bulkWrite,
// aggregate, createIndex/createIndexes, watch.
// ---------------------------------------------------------------------------

class MockCollection {
  constructor(name) {
    this.collectionName = name;
    this.s = stores.get(name) || [];
    stores.set(name, this.s);
  }

  find(filter = {}, options = {}) {
    const matched = this.s.filter((d) => matchesFilter(d, filter));
    const cursor = new MockCursor(matched);
    if (options.sort) cursor.sort(options.sort);
    if (options.skip) cursor.skip(options.skip);
    if (options.limit) cursor.limit(options.limit);
    if (options.projection) cursor.project(options.projection);
    return cursor;
  }

  async findOne(filter = {}, options = {}) {
    const doc = this.s.find((d) => matchesFilter(d, filter));
    return doc ? projectDoc(doc, options.projection) : null;
  }

  async insertOne(doc) {
    const stored = { ...doc, _id: doc._id ?? new ObjectId() };
    this.s.push(stored);
    return { acknowledged: true, insertedId: stored._id };
  }

  async insertMany(docs) {
    const insertedIds = {};
    docs.forEach((doc, i) => {
      const stored = { ...doc, _id: doc._id ?? new ObjectId() };
      this.s.push(stored);
      insertedIds[i] = stored._id;
    });
    return { acknowledged: true, insertedCount: docs.length, insertedIds };
  }

  async updateOne(filter, update, options = {}) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    if (index >= 0) {
      const before = JSON.stringify(this.s[index]);
      applyUpdate(this.s[index], update);
      const modified = JSON.stringify(this.s[index]) !== before ? 1 : 0;
      return updateResult(1, modified, null);
    }
    if (options.upsert) {
      const doc = { ...filterEqualityFields(filter), _id: filter._id ?? new ObjectId() };
      if (isOperatorUpdate(update) && update.$setOnInsert) {
        for (const [k, v] of Object.entries(update.$setOnInsert)) setPath(doc, k, v);
      }
      if (isOperatorUpdate(update)) {
        const { $setOnInsert, ...rest } = update;
        if (Object.keys(rest).length) mingoUpdate(doc, rest);
      } else {
        for (const [k, v] of Object.entries(update || {})) setPath(doc, k, v);
      }
      this.s.push(doc);
      return updateResult(0, 0, doc._id);
    }
    return updateResult(0, 0, null);
  }

  async updateMany(filter, update, options = {}) {
    let matched = 0;
    let modified = 0;
    for (const doc of this.s) {
      if (!matchesFilter(doc, filter)) continue;
      matched += 1;
      const before = JSON.stringify(doc);
      applyUpdate(doc, update);
      if (JSON.stringify(doc) !== before) modified += 1;
    }
    if (matched === 0 && options.upsert) {
      const doc = { ...filterEqualityFields(filter), _id: filter._id ?? new ObjectId() };
      if (update && update.$setOnInsert) {
        for (const [k, v] of Object.entries(update.$setOnInsert)) setPath(doc, k, v);
      }
      this.s.push(doc);
      return updateResult(0, 0, doc._id);
    }
    return updateResult(matched, modified, null);
  }

  async replaceOne(filter, replacement, options = {}) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    if (index >= 0) {
      const id = this.s[index]._id;
      this.s[index] = { ...replacement, _id: replacement._id ?? id };
      return updateResult(1, 1, null);
    }
    if (options.upsert) {
      const doc = { ...replacement, _id: replacement._id ?? new ObjectId() };
      this.s.push(doc);
      return updateResult(0, 0, doc._id);
    }
    return updateResult(0, 0, null);
  }

  async findOneAndUpdate(filter, update, options = {}) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    const wantAfter =
      options.returnDocument === "after" || options.new === true || options.returnOriginal === false;
    if (index >= 0) {
      const before = { ...this.s[index] };
      applyUpdate(this.s[index], update);
      return wantAfter ? { ...this.s[index] } : before;
    }
    if (options.upsert) {
      const doc = { ...filterEqualityFields(filter), _id: filter._id ?? new ObjectId() };
      if (isOperatorUpdate(update)) {
        const { $setOnInsert, ...rest } = update;
        if ($setOnInsert) for (const [k, v] of Object.entries($setOnInsert)) setPath(doc, k, v);
        if (Object.keys(rest).length) mingoUpdate(doc, rest);
      } else {
        for (const [k, v] of Object.entries(update || {})) setPath(doc, k, v);
      }
      this.s.push(doc);
      return wantAfter ? { ...doc } : null;
    }
    return null;
  }

  async findOneAndDelete(filter) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    if (index < 0) return null;
    const [removed] = this.s.splice(index, 1);
    return { ...removed };
  }

  async findOneAndReplace(filter, replacement, options = {}) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    const wantAfter =
      options.returnDocument === "after" || options.new === true || options.returnOriginal === false;
    if (index >= 0) {
      const before = this.s[index];
      this.s[index] = { ...replacement, _id: replacement._id ?? before._id };
      return wantAfter ? { ...this.s[index] } : { ...before };
    }
    if (options.upsert) {
      const doc = { ...replacement, _id: replacement._id ?? new ObjectId() };
      this.s.push(doc);
      return wantAfter ? { ...doc } : null;
    }
    return null;
  }

  async deleteOne(filter) {
    const index = this.s.findIndex((d) => matchesFilter(d, filter));
    if (index < 0) return { acknowledged: true, deletedCount: 0 };
    this.s.splice(index, 1);
    return { acknowledged: true, deletedCount: 1 };
  }

  async deleteMany(filter = {}) {
    let deleted = 0;
    for (let i = this.s.length - 1; i >= 0; i--) {
      if (matchesFilter(this.s[i], filter)) {
        this.s.splice(i, 1);
        deleted += 1;
      }
    }
    return { acknowledged: true, deletedCount: deleted };
  }

  async countDocuments(filter = {}) {
    return this.s.filter((d) => matchesFilter(d, filter)).length;
  }

  async estimatedDocumentCount() {
    return this.s.length;
  }

  async distinct(field, filter = {}) {
    const values = [];
    for (const doc of this.s) {
      if (!matchesFilter(doc, filter)) continue;
      const v = getPath(doc, field);
      if (Array.isArray(v)) {
        for (const item of v) if (!values.some((x) => sameValue(x, item))) values.push(item);
      } else if (v !== undefined && !values.some((x) => sameValue(x, v))) {
        values.push(v);
      }
    }
    return values;
  }

  async bulkWrite(operations = []) {
    const result = {
      acknowledged: true,
      insertedCount: 0,
      matchedCount: 0,
      modifiedCount: 0,
      deletedCount: 0,
      upsertedCount: 0,
      insertedIds: {},
      upsertedIds: {},
    };
    let insertIndex = 0;
    for (const op of operations) {
      if (op.insertOne) {
        await this.insertOne(op.insertOne.document);
        result.insertedCount += 1;
        insertIndex += 1;
      } else if (op.updateOne) {
        const r = await this.updateOne(op.updateOne.filter, op.updateOne.update, op.updateOne);
        result.matchedCount += r.matchedCount;
        result.modifiedCount += r.modifiedCount;
        result.upsertedCount += r.upsertedCount;
        if (r.upsertedId) result.upsertedIds[insertIndex] = r.upsertedId;
      } else if (op.updateMany) {
        const r = await this.updateMany(op.updateMany.filter, op.updateMany.update, op.updateMany);
        result.matchedCount += r.matchedCount;
        result.modifiedCount += r.modifiedCount;
        result.upsertedCount += r.upsertedCount;
      } else if (op.replaceOne) {
        const r = await this.replaceOne(op.replaceOne.filter, op.replaceOne.replacement, op.replaceOne);
        result.matchedCount += r.matchedCount;
        result.modifiedCount += r.modifiedCount;
        result.upsertedCount += r.upsertedCount;
      } else if (op.deleteOne) {
        result.deletedCount += (await this.deleteOne(op.deleteOne.filter)).deletedCount;
      } else if (op.deleteMany) {
        result.deletedCount += (await this.deleteMany(op.deleteMany.filter)).deletedCount;
      }
    }
    return result;
  }

  aggregate(pipeline = [], options = {}) {
    const docs = this.s.map((d) => ({ ...d }));
    // mingo matches ids strictly while Mongoose may pass a string id, so the
    // pipeline runs on stringified ids and the group keys are restored below.
    const prepared = normalizeIds(docs);
    const result = mingoAggregate(prepared, pipeline);
    return new MockCursor(result.map((d) => restoreIds(d)));
  }

  async createIndex() {
    return "mock_1";
  }

  async createIndexes() {
    return [];
  }

  async indexExists() {
    return false;
  }

  async drop() {
    this.s.length = 0;
    return true;
  }

  watch() {
    // No change stream in the mock. Return an empty async iterator so a caller
    // that listens simply never hears anything.
    return {
      [Symbol.asyncIterator]() {
        return { next: async () => ({ value: undefined, done: true }) };
      },
      on() { return this; },
      close() { return this; },
    };
  }
}

// Convert ObjectIds to their string form for mingo, then turn key values that
// look like ids back into ObjectIds. Aggregation output is plain data, so this
// keeps group keys usable as ids by callers.
const normalizeIds = (docs) =>
  docs.map((doc) =>
    Object.fromEntries(
      Object.entries(doc).map(([k, v]) => [
        k,
        v instanceof ObjectId ? v.toString() : Array.isArray(v) ? v.map((x) => (x instanceof ObjectId ? x.toString() : x)) : v,
      ])
    )
  );

const restoreIds = (doc) => {
  if (doc == null || typeof doc !== "object") return doc;
  if (doc instanceof Date || doc instanceof ObjectId) return doc;
  if (Array.isArray(doc)) return doc.map(restoreIds);
  return Object.fromEntries(
    Object.entries(doc).map(([k, v]) => {
      if (k === "_id" && typeof v === "string" && /^[a-f0-9]{24}$/i.test(v)) return [k, new ObjectId(v)];
      return [k, restoreIds(v)];
    })
  );
};

export const getMockCollection = (name) => new MockCollection(name);

export const clearMockStore = () => stores.clear();

// True when a stored document was changed by reaching a path the mock cannot
// run. Kept for debugging; controllers do not depend on it.
export const hasUnknownOperator = (update) =>
  isOperatorUpdate(update) && Object.keys(update).some((k) => !OPERATOR_KEYS.has(k) && k !== "$setOnInsert");
