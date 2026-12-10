// Picks the database driver by itself, in this order:
//
//   1. MONGO_URI is set          -> that real MongoDB (Atlas or a local server)
//   2. DB_DRIVER=mock, or we are in StackBlitz (STACKBLITZ=true)
//                                 -> the in-memory mock (mockStore.js)
//   3. otherwise                  -> mongodb-memory-server, as a normal clone
//                                    has always worked
//   4. the memory server fails to start or download
//                                 -> the mock, with one clear log line
//
// The mock path never touches the network and needs no download, so the app
// also runs inside StackBlitz / WebContainers, where no MongoDB binary can
// run. Mongoose, the models and the seed are the same on every path.

import mongoose from "mongoose";
import path from "path";
import { mkdir, unlink } from "fs/promises";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_NAME = "ems";
const PROJECT_DB_PATH = path.join(__dirname, "../../data/ems/mongodb");

let projectMongo = null;
let mockMode = false;

const wantsMock = () =>
  (process.env.DB_DRIVER || "").toLowerCase() === "mock" || process.env.STACKBLITZ === "true";

// Kills any leftover mongod.exe process from an abrupt Windows watcher restart
// and removes stale lock files if present.
const cleanupStaleMongo = async () => {
  if (process.platform === "win32") {
    try {
      execSync("taskkill /F /IM mongod.exe /T", { stdio: "ignore" });
    } catch {
      // No lingering mongod.exe process was found
    }
  }

  try {
    await unlink(path.join(PROJECT_DB_PATH, "mongod.lock"));
  } catch {
    // Lock file didn't exist or was already removed
  }
};

const startMemoryServer = async () => {
  const { MongoMemoryServer } = await import("mongodb-memory-server");

  await mkdir(PROJECT_DB_PATH, { recursive: true });
  await cleanupStaleMongo();

  projectMongo = await MongoMemoryServer.create({
    instance: {
      dbPath: PROJECT_DB_PATH,
      storageEngine: "wiredTiger",
    },
  });

  return projectMongo.getUri(DB_NAME);
};

// Point every model's collection at the in-memory store. Mongoose still owns
// the schemas, casting, hooks and populate; only the storage changes.
//
// Mongoose wraps each driver collection: the wrapper copies the driver
// methods onto itself and, when a method runs, calls the real collection
// stored on `this.collection`. So the mock is installed exactly there. The
// wrapper also only runs a method at once when connection is open, so the
// connection is marked open and buffering is turned off.
const useMockStore = async () => {
  const { getMockCollection } = await import("./mockStore.js");

  const conn = mongoose.connection;
  conn.config.bufferCommands = false;
  conn._readyState = 1;
  conn.name = DB_NAME;
  // A collection opened while the connection looks open asks conn.db for the
  // real collection. Give it the mock instead, so no socket is ever needed.
  conn.db = { collection: (name) => getMockCollection(name) };

  // Route every collection the connection hands out to the mock. Models built
  // before this point already hold a collection object, so they are rebuilt
  // below through the same method.
  const originalCollection = conn.collection.bind(conn);
  conn.collection = function (name, options) {
    const collection = originalCollection(name, options);
    collection.collection = getMockCollection(name);
    // The wrapper queued nothing, and an "open" that never happened must not
    // be replayed as a real database open.
    collection.buffer = false;
    collection._mock = true;
    return collection;
  };

  for (const model of Object.values(conn.models)) {
    const collectionName = model.collection.collectionName || model.collection.name;
    const fresh = conn.collection(collectionName);
    model.collection = fresh;
    model.$__collection = fresh;
    model.prototype.collection = fresh;
    model.prototype.$collection = fresh;
    // Documents save through the symbol-keyed collection on the prototype.
    for (const key of Object.getOwnPropertySymbols(model.prototype)) {
      if (String(key).includes("Model#collection")) model.prototype[key] = fresh;
    }
  }

  console.log("[DB] Using the in-memory mock database (no download, no server).");
};

// Connect with a short timeout so a bad MONGO_URI fails fast with one clear
// message instead of hanging.
const connectReal = async (uri) => {
  try {
    await mongoose.connect(uri, {
      dbName: DB_NAME,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
  } catch (err) {
    console.error(`[DB] Could not connect to MongoDB at MONGO_URI. Check the address and try again. (${err.message})`);
    process.exit(1);
  }
  console.log(`[DB] MongoDB connected → ${mongoose.connection.name}`);
};

const connectDB = async () => {
  // 1. An explicit MongoDB address always wins.
  if (process.env.MONGO_URI) {
    await connectReal(process.env.MONGO_URI);
    return;
  }

  // 2. StackBlitz (or an explicit request) uses the mock.
  if (wantsMock()) {
    mockMode = true;
    await useMockStore();
    return;
  }

  // 3. A normal clone keeps the project-local persistent store.
  try {
    const uri = await startMemoryServer();
    console.log(`[DB] Project-local MongoDB files → ${PROJECT_DB_PATH} (database: ${DB_NAME})`);
    await connectReal(uri);
  } catch (err) {
    // 4. The memory server could not download or start here. Do not crash.
    console.log("Memory server is not available here. Using the mock database.");
    mockMode = true;
    await useMockStore();
  }
};

export const closeDB = async () => {
  try {
    if (!mockMode) await mongoose.disconnect();
    if (projectMongo) {
      // Keep the data directory: only the mongod process is stopped.
      await projectMongo.stop({ doCleanup: false });
      projectMongo = null;
    }
  } catch (err) {
    console.error("[DB] Error closing MongoDB:", err);
  }
};

const handleShutdown = async () => {
  await closeDB();
  process.exit(0);
};

process.on("SIGINT", handleShutdown);
process.on("SIGTERM", handleShutdown);
process.once("SIGUSR2", handleShutdown);

export default connectDB;
