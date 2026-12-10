import Asset from "../models/Asset.js";
import Employee from "../models/Employee.js";
import { logAudit } from "../utils/helpers.js";
import { getAssetSummary, nextAssetTag } from "../utils/assets.js";

const CATEGORY_FALLBACK = "Other";
const EDITABLE_STATUSES = ["available", "maintenance", "retired"];
const MAX_VALUE = 1_000_000_000;

const clean = (value, max = 120) => String(value ?? "").trim().slice(0, max);

const assetPayload = (body) => {
  const name = clean(body.name, 100);
  const category = clean(body.category, 60) || CATEGORY_FALLBACK;
  const serial = clean(body.serial, 120);
  const notes = clean(body.notes, 500);
  const value = Number(body.value);
  return {
    name,
    category,
    serial,
    notes,
    value: Number.isFinite(value) && value >= 0 ? Math.min(value, MAX_VALUE) : 0,
    purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : undefined,
  };
};

const ASSIGNEE_FIELDS = "fullName employeeCode department status";

const serializeAsset = (asset) => {
  const json = asset.toObject();
  const assignments = json.assignments || [];
  return {
    ...json,
    currentAssignment: assignments.find((entry) => !entry.returnedAt) || null,
  };
};

const populatedAsset = async (asset) => {
  await asset.populate("assignments.employee", ASSIGNEE_FIELDS);
  return serializeAsset(asset);
};

// GET /api/assets?status=&category=&search=
export const listAssets = async (req, res) => {
  try {
    const { status, category, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { name: rx },
        { assetTag: rx },
        { serial: rx },
        { category: rx },
      ];
    }

    const assets = await Asset.find(filter)
      .populate("assignments.employee", ASSIGNEE_FIELDS)
      .sort({ status: 1, createdAt: -1 });

    res.json({ assets: assets.map(serializeAsset) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const assetSummary = async (req, res) => {
  try {
    res.json({ summary: await getAssetSummary() });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/assets (admin only)
export const createAsset = async (req, res) => {
  try {
    const payload = assetPayload(req.body || {});
    if (!payload.name) return res.status(400).json({ message: "Asset name is required" });
    if (payload.serial) {
      const duplicate = await Asset.findOne({ serial: payload.serial });
      if (duplicate) return res.status(409).json({ message: "An asset with this serial already exists" });
    }

    const requestedStatus = EDITABLE_STATUSES.includes(req.body?.status) ? req.body.status : "available";
    const asset = await Asset.create({
      ...payload,
      assetTag: await nextAssetTag(),
      status: requestedStatus,
    });

    await logAudit(req, "asset.created", asset.assetTag, `${asset.name}${asset.serial ? ` (${asset.serial})` : ""}`);
    res.status(201).json({ message: `${asset.name} added to the asset inventory`, asset });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/assets/:id (admin only)
export const updateAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });

    // A cleared or missing value field means "keep the old value", not zero.
    const body = { ...req.body };
    if (body.value === "" || body.value === null || body.value === undefined) delete body.value;
    const payload = assetPayload({ ...asset.toObject(), ...body });
    if (!payload.name) return res.status(400).json({ message: "Asset name is required" });
    if (payload.serial && payload.serial !== asset.serial) {
      const duplicate = await Asset.findOne({ serial: payload.serial, _id: { $ne: asset._id } });
      if (duplicate) return res.status(409).json({ message: "An asset with this serial already exists" });
    }

    const requestedStatus = req.body?.status;
    if (asset.assignments.some((entry) => !entry.returnedAt)) {
      if (requestedStatus && requestedStatus !== "assigned") {
        return res.status(400).json({ message: "Return this asset before changing its status" });
      }
    } else if (requestedStatus && EDITABLE_STATUSES.includes(requestedStatus)) {
      asset.status = requestedStatus;
    }

    // assetPayload sets purchaseDate to undefined when there is none; do not
    // let that clear a stored date.
    if (payload.purchaseDate === undefined) delete payload.purchaseDate;
    Object.assign(asset, payload);
    await asset.save();

    await logAudit(req, "asset.updated", asset.assetTag, asset.name);
    res.json({ message: "Asset updated", asset: await populatedAsset(asset) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/assets/:id (admin only). Assigned assets must be returned first.
export const deleteAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    if (asset.assignments.some((entry) => !entry.returnedAt)) {
      return res.status(400).json({ message: "Return this asset before removing it from the inventory" });
    }

    await asset.deleteOne();
    await logAudit(req, "asset.deleted", asset.assetTag, asset.name);
    res.json({ message: `${asset.name} removed from the asset inventory` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/assets/:id/assign (admin/hr)
export const assignAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });

    const employeeId = req.body?.employeeId;
    const employee = employeeId ? await Employee.findById(employeeId) : null;
    if (!employee) return res.status(404).json({ message: "Select an employee to receive this asset" });
    if (employee.status === "resigned")
      return res.status(400).json({ message: "Assets cannot be assigned to a resigned employee" });
    if (req.user.employee && String(req.user.employee) === String(employee._id))
      return res.status(400).json({ message: "Assign assets to another employee" });
    if (asset.status === "maintenance" || asset.status === "retired")
      return res.status(400).json({ message: "Only an available asset can be assigned" });
    if (asset.assignments.some((entry) => !entry.returnedAt))
      return res.status(400).json({ message: "Return this asset before assigning it to someone else" });

    asset.assignments.push({
      employee: employee._id,
      assignedAt: new Date(),
      assignedBy: req.user._id,
    });
    asset.status = "assigned";
    await asset.save();

    await logAudit(
      req,
      "asset.assigned",
      asset.assetTag,
      `${asset.name} → ${employee.fullName} (${employee.employeeCode})`
    );
    res.json({
      message: `${asset.name} assigned to ${employee.fullName}`,
      asset: await populatedAsset(asset),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/assets/:id/return (admin/hr)
export const returnAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    const current = asset.assignments.find((entry) => !entry.returnedAt);
    if (!current) return res.status(400).json({ message: "This asset is not currently assigned" });

    current.returnedAt = new Date();
    current.returnedBy = req.user._id;
    asset.status = "available";
    await asset.save();

    await logAudit(req, "asset.returned", asset.assetTag, asset.name);
    res.json({
      message: `${asset.name} returned to the available inventory`,
      asset: await populatedAsset(asset),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
