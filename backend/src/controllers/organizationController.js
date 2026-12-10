import Department from "../models/Department.js";
import Designation from "../models/Designation.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import { logAudit } from "../utils/helpers.js";

const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const countsBy = (field) =>
  Employee.aggregate([
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);

// GET /api/departments — readable by signed-in staff (forms use it)
export const listDepartments = async (req, res) => {
  try {
    const canSeeInactive = ["admin", "hr"].includes(req.user.role);
    const filter = canSeeInactive ? {} : { isActive: true };
    const [departments, counts] = await Promise.all([
      Department.find(filter).sort({ name: 1 }),
      countsBy("department"),
    ]);
    const byName = new Map(counts.map((c) => [c._id, c.count]));
    res.json({
      departments: departments.map((d) => ({
        ...d.toObject(),
        employeeCount: byName.get(d.name) || 0,
      })),
      unassigned: counts
        .filter((c) => !departments.some((d) => d.name === c._id))
        .map((c) => ({ department: c._id, count: c.count })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/departments (admin)
export const createDepartment = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const description = String(req.body?.description || "").trim();
    if (!name) return res.status(400).json({ message: "Department name is required" });

    const rawCoverage = Number(req.body?.minimumCoverage ?? 60);
    if (!Number.isFinite(rawCoverage) || rawCoverage < 0 || rawCoverage > 100)
      return res.status(400).json({ message: "Minimum coverage must be between 0 and 100" });
    const minimumCoverage = Math.round(rawCoverage);

    const duplicate = await Department.findOne({ name: new RegExp(`^${escapeRx(name)}$`, "i") });
    if (duplicate) return res.status(409).json({ message: "A department with this name already exists" });

    const department = await Department.create({ name, description, minimumCoverage });

    await logAudit(req, "department.created", department.name);
    res.status(201).json({ message: `Department "${department.name}" created`, department });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/departments/:id (admin)
// Renaming updates every employee in the department, so the rest of the app
// (filters, manager scoping, payroll) keeps referring to one consistent name.
export const updateDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    if (!department) return res.status(404).json({ message: "Department not found" });

    const oldName = department.name;
    const name = req.body?.name !== undefined ? String(req.body.name).trim() : oldName;
    if (!name) return res.status(400).json({ message: "Department name cannot be empty" });

    if (name !== oldName) {
      const duplicate = await Department.findOne({
        _id: { $ne: department._id },
        name: new RegExp(`^${escapeRx(name)}$`, "i"),
      });
      if (duplicate) return res.status(409).json({ message: "A department with this name already exists" });
      department.name = name;
      await Employee.updateMany({ department: oldName }, { $set: { department: name } });
      await Designation.updateMany({ department: oldName }, { $set: { department: name } });
    }

    if (req.body?.description !== undefined)
      department.description = String(req.body.description).trim();

    if (req.body?.minimumCoverage !== undefined && req.body?.minimumCoverage !== null) {
      const rawCoverage = Number(req.body.minimumCoverage);
      if (!Number.isFinite(rawCoverage) || rawCoverage < 0 || rawCoverage > 100)
        return res.status(400).json({ message: "Minimum coverage must be between 0 and 100" });
      department.minimumCoverage = Math.round(rawCoverage);
    }

    if (req.body?.isActive !== undefined) department.isActive = !!req.body.isActive;

    await department.save();
    await logAudit(
      req,
      "department.updated",
      department.name,
      name !== oldName ? `Renamed from ${oldName}` : undefined
    );
    res.json({ message: "Department updated", department });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/departments/:id (admin) — only empty departments
export const deleteDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    if (!department) return res.status(404).json({ message: "Department not found" });

    const assigned = await Employee.countDocuments({ department: department.name });
    if (assigned > 0)
      return res.status(409).json({
        message: `Move the ${assigned} employee${assigned === 1 ? "" : "s"} in this department first`,
      });

    await department.deleteOne();
    await logAudit(req, "department.deleted", department.name);
    res.json({ message: `Department "${department.name}" deleted` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/designations — readable by signed-in staff
export const listDesignations = async (req, res) => {
  try {
    const filter = {};
    if (req.query.department) filter.department = String(req.query.department).trim();
    const [designations, counts] = await Promise.all([
      Designation.find(filter).sort({ department: 1, title: 1 }),
      countsBy("designation"),
    ]);
    const byTitle = new Map(counts.map((c) => [c._id, c.count]));
    res.json({
      designations: designations.map((d) => ({
        ...d.toObject(),
        employeeCount: byTitle.get(d.title) || 0,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/designations (admin)
export const createDesignation = async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const departmentName = String(req.body?.department || "").trim();
    if (!title) return res.status(400).json({ message: "Designation title is required" });
    if (!departmentName) return res.status(400).json({ message: "Department is required" });

    const department = await Department.findOne({
      name: new RegExp(`^${escapeRx(departmentName)}$`, "i"),
    });
    if (!department) return res.status(400).json({ message: "Select a valid department" });

    const duplicate = await Designation.findOne({ title: new RegExp(`^${escapeRx(title)}$`, "i") });
    if (duplicate) return res.status(409).json({ message: "This designation already exists" });

    const designation = await Designation.create({ title, department: department.name });
    await logAudit(req, "designation.created", title, department.name);
    res.status(201).json({ message: `Designation "${title}" created`, designation });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/designations/:id (admin)
export const updateDesignation = async (req, res) => {
  try {
    const designation = await Designation.findById(req.params.id);
    if (!designation) return res.status(404).json({ message: "Designation not found" });

    const oldTitle = designation.title;
    const title = req.body?.title !== undefined ? String(req.body.title).trim() : oldTitle;
    if (!title) return res.status(400).json({ message: "Designation title cannot be empty" });
    const titleChanged = title !== oldTitle;

    if (titleChanged) {
      const duplicate = await Designation.findOne({
        _id: { $ne: designation._id },
        title: new RegExp(`^${escapeRx(title)}$`, "i"),
      });
      if (duplicate) return res.status(409).json({ message: "This designation already exists" });
    }

    let nextDepartment = designation.department;
    let departmentMoved = false;
    if (req.body?.department !== undefined) {
      const departmentName = String(req.body.department).trim();
      if (!departmentName) return res.status(400).json({ message: "Department is required" });
      const department = await Department.findOne({
        name: new RegExp(`^${escapeRx(departmentName)}$`, "i"),
      });
      if (!department) return res.status(400).json({ message: "Select a valid department" });

      nextDepartment = department.name;
      departmentMoved =
        String(designation.department || "").toLowerCase() !== nextDepartment.toLowerCase();

      // Moving a title would leave its current holders in a department that no
      // longer owns the title. Reject before renaming anything or moving staff.
      if (departmentMoved) {
        const used = await Employee.countDocuments({ designation: oldTitle });
        if (used > 0)
          return res.status(409).json({
            message: `${used} employee${used === 1 ? " is" : "s are"} still on "${oldTitle}". Reassign them before moving this designation to ${nextDepartment}.`,
          });
      }
    }

    if (titleChanged) {
      designation.title = title;
      await Employee.updateMany({ designation: oldTitle }, { $set: { designation: title } });
    }
    if (designation.department !== nextDepartment) designation.department = nextDepartment;

    if (req.body?.isActive !== undefined) designation.isActive = !!req.body.isActive;
    await designation.save();

    await logAudit(req, "designation.updated", designation.title);
    res.json({ message: "Designation updated", designation });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/designations/:id (admin) — only unused designations
export const deleteDesignation = async (req, res) => {
  try {
    const designation = await Designation.findById(req.params.id);
    if (!designation) return res.status(404).json({ message: "Designation not found" });

    const used = await Employee.countDocuments({ designation: designation.title });
    if (used > 0)
      return res.status(409).json({
        message: `${used} employee${used === 1 ? " is" : "s are"} still on this designation`,
      });

    await designation.deleteOne();
    await logAudit(req, "designation.deleted", designation.title);
    res.json({ message: `Designation "${designation.title}" deleted` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/organization/managers (admin) — manager accounts employees can be assigned to
export const listManagers = async (req, res) => {
  try {
    const users = await User.find({ role: "manager", isActive: true }).select("_id");
    const managers = await Employee.find({ user: { $in: users.map((u) => u._id) } })
      .select("fullName employeeCode department")
      .sort({ fullName: 1 });
    res.json({ managers });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
