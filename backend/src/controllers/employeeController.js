import Employee from "../models/Employee.js";
import Department from "../models/Department.js";
import User from "../models/User.js";
import Task from "../models/Task.js";
import Asset from "../models/Asset.js";
import {
  createEmployeeWithAccount,
  escapeRegex,
  logAudit,
  sendEmail,
  notifyMany,
  validateEmployeeDesignation,
} from "../utils/helpers.js";
import { canAccessEmployee, isOrgWide, managerScopeIds } from "../utils/access.js";
import { assignedAssetsByEmployee } from "../utils/assets.js";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const uploadsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

// Best-effort cleanup of the previous local file when an upload is replaced.
const removeUploadedFile = (url) => {
  if (!url?.startsWith("/uploads/")) return;
  fs.unlink(path.join(uploadsDir, path.basename(url)), () => {});
};

// A task counts as "current work" until it is completed.
const ACTIVE_STATUSES = ["todo", "in-progress", "review"];

const normalizeSkills = (value) => {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  return [...new Set(raw.map((s) => String(s).trim()).filter(Boolean))].slice(0, 20);
};

// Direct reports are Employee ids. Keep the helper defensive so a malformed id
// comes back as a 400 rather than a Mongoose cast error.
const normalizeReportIds = (value) =>
  [...new Set((Array.isArray(value) ? value : []).map(String).filter((id) => /^[a-f0-9]{24}$/i.test(id)))];

const validateReportIds = async (reportIds) => {
  if (!reportIds.length) return null;
  const found = await Employee.find({ _id: { $in: reportIds } }).select("_id");
  if (found.length !== reportIds.length) return "One or more selected direct reports could not be found";
  return null;
};

// Tasks reference a User (assignedTo); Employee records point at that User.
// Roll up active/completed/overdue counts for a batch of User ids in one query.
const workloadByUser = async (userIds) => {
  const ids = (userIds || []).filter(Boolean);
  if (!ids.length) return new Map();
  const rows = await Task.aggregate([
    { $match: { assignedTo: { $in: ids } } },
    {
      $group: {
        _id: "$assignedTo",
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $in: ["$status", ACTIVE_STATUSES] }, 1, 0] } },
        completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
        overdue: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: [{ $type: "$dueDate" }, "date"] },
                  { $lt: ["$dueDate", new Date()] },
                  { $in: ["$status", ACTIVE_STATUSES] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

// Normalise counts into the shape the UI reads. No active tasks → idle.
const shapeWorkload = (row) => {
  const r = row || {};
  const active = r.active || 0;
  return {
    total: r.total || 0,
    active,
    completed: r.completed || 0,
    overdue: r.overdue || 0,
    status: active > 0 ? "assigned" : "idle",
  };
};

// GET /api/employees/revision — a cheap change stamp for the client's
// auto-refresh poll. It changes when an employee, reporting line or asset
// record changes, without exposing a full employee or asset list.
export const employeeRevision = async (req, res) => {
  try {
    const [count, latest, assetCount, latestAsset] = await Promise.all([
      Employee.countDocuments(),
      Employee.findOne().sort({ updatedAt: -1 }).select("updatedAt").lean(),
      Asset.countDocuments(),
      Asset.findOne().sort({ updatedAt: -1 }).select("updatedAt").lean(),
    ]);
    const updatedAt = latest?.updatedAt ? new Date(latest.updatedAt).getTime() : 0;
    const assetUpdatedAt = latestAsset?.updatedAt ? new Date(latestAsset.updatedAt).getTime() : 0;
    res.set("Cache-Control", "no-store");
    res.json({ revision: `${count}:${updatedAt}:${assetCount}:${assetUpdatedAt}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/employees?department=&search=&page=&limit=
export const listEmployees = async (req, res) => {
  try {
    const { department, search } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = {};
    if (department) filter.department = department;

    // Managers only see the employees assigned to them; admin/HR see all.
    if (req.user.role === "manager") {
      filter._id = { $in: await managerScopeIds(req.user.employee) };
    }
    if (search) {
      // User text is escaped: an invalid pattern would otherwise throw, and a
      // pathological one could stall the database.
      const rx = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ fullName: rx }, { employeeCode: rx }, { designation: rx }];
    }

    const total = await Employee.countDocuments(filter);
    const employees = await Employee.find(filter)
      .populate("user", "email role isActive")
      .populate("reportingManager", "fullName employeeCode")
      .sort({ employeeCode: 1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    // Attach each employee's current work status and a read-only view of the
    // assets assigned to them. Asset assignment itself lives only in Asset.
    const [workload, assignedAssets] = await Promise.all([
      workloadByUser(employees.map((e) => e.user?._id)),
      assignedAssetsByEmployee(employees.map((e) => e._id)),
    ]);
    const withWork = employees.map((e) => ({
      ...e.toObject(),
      assignedAssets: assignedAssets.get(String(e._id)) || [],
      workload: shapeWorkload(workload.get(String(e.user?._id))),
    }));

    res.json({ employees: withWork, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/employees/:id  (id = employee _id or "me")
export const getEmployee = async (req, res) => {
  try {
    const target = req.params.id ?? "me";
    const employee =
      target === "me"
        ? await Employee.findById(req.user.employee)
        : await Employee.findById(target);
    if (!employee) return res.status(404).json({ message: "Employee not found" });

    // Role + department scope is enforced here, not only by hiding links.
    if (!(await canAccessEmployee(req.user, employee._id)))
      return res.status(403).json({ message: "You do not have access to this employee record" });

    await employee.populate([
      { path: "user", select: "email role isActive lastLoginAt" },
      { path: "reportingManager", select: "fullName employeeCode designation" },
    ]);

    const assets = await assignedAssetsByEmployee([employee._id]);
    res.json({
      employee: { ...employee.toObject(), assignedAssets: assets.get(String(employee._id)) || [] },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/employees/:id/work — current assignments for one employee
// Used by the View drawer so the approver can see exactly what they are on.
export const getEmployeeWork = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id).select(
      "fullName employeeCode designation department user"
    );
    if (!employee) return res.status(404).json({ message: "Employee not found" });
    if (!(await canAccessEmployee(req.user, employee._id)))
      return res.status(403).json({ message: "You do not have access to this employee record" });

    if (!employee.user) {
      return res.json({
        employee: { _id: employee._id, fullName: employee.fullName, employeeCode: employee.employeeCode },
        tasks: [],
        workload: shapeWorkload(null),
      });
    }

    const tasks = await Task.find({ assignedTo: employee.user })
      .populate("assignedBy", "name role")
      .lean();

    const order = { "in-progress": 0, review: 1, todo: 2, completed: 3 };
    const now = new Date();
    tasks.sort(
      (a, b) =>
        (order[a.status] ?? 9) - (order[b.status] ?? 9) ||
        new Date(a.dueDate || 8.64e15) - new Date(b.dueDate || 8.64e15)
    );

    const counts = { total: tasks.length, active: 0, completed: 0, overdue: 0 };
    for (const t of tasks) {
      const isActive = ACTIVE_STATUSES.includes(t.status);
      if (isActive) counts.active += 1;
      else if (t.status === "completed") counts.completed += 1;
      if (isActive && t.dueDate && new Date(t.dueDate) < now) counts.overdue += 1;
    }

    res.json({
      employee: { _id: employee._id, fullName: employee.fullName, employeeCode: employee.employeeCode },
      tasks,
      workload: shapeWorkload(counts),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/employees  (admin/hr)
export const createEmployee = async (req, res) => {
  try {
    const { fullName, email, department, designation, baseSalary, joiningDate, role } = req.body;
    // Number("") is 0, so an empty salary must fail here, not become zero.
    if (!fullName || !email || !department || !designation || baseSalary == null || baseSalary === "")
      return res.status(400).json({ message: "Missing required fields" });

    // Administrator accounts are provisioned separately, never from this form.
    // HR can create staff accounts but never fellow HR users.
    const newRole = role || "employee";
    if (newRole === "admin")
      return res.status(403).json({ message: "Administrator accounts cannot be created here" });
    if (req.user.role === "hr" && !["employee", "manager"].includes(newRole))
      return res.status(403).json({ message: "HR cannot create admin or HR accounts" });

    // A manager can be created together with the team that will report to them.
    // Reports are linked after the manager's Employee record exists.
    const reportIds = normalizeReportIds(req.body.reportIds);
    if (reportIds.length && newRole !== "manager")
      return res.status(400).json({ message: "Direct reports can only be assigned to a manager account" });
    const reportError = await validateReportIds(reportIds);
    if (reportError) return res.status(400).json({ message: reportError });

    // Departments are admin-managed master data — don't accept unknown names.
    const dept = await Department.findOne({ name: department, isActive: true });
    if (!dept && (await Department.countDocuments()) > 0)
      return res.status(400).json({ message: "Select an active department from the list" });

    const resolvedDepartment = dept?.name || String(department).trim();
    const designationCheck = await validateEmployeeDesignation(designation, resolvedDepartment);
    if (designationCheck.error)
      return res.status(400).json({ message: designationCheck.error });

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ message: "A user with this email already exists" });

    // Generate sequential employee code
    const count = await Employee.countDocuments();
    const employeeCode = `EMP-${String(count + 1).padStart(3, "0")}`;
    // Ensure uniqueness if codes were seeded differently
    const codeTaken = await Employee.findOne({ employeeCode });
    const finalCode = codeTaken ? `EMP-${Date.now().toString().slice(-5)}` : employeeCode;

    const tempPassword = crypto.randomBytes(4).toString("hex"); // 8-char temp password
    const { user, employee } = await createEmployeeWithAccount(
      {
        ...req.body,
        employeeCode: finalCode,
        email,
        role: newRole,
        department: resolvedDepartment,
        designation: designationCheck.designation.title,
        skills: normalizeSkills(req.body.skills),
      },
      tempPassword
    );

    if (reportIds.length) {
      await Employee.updateMany(
        { _id: { $in: reportIds } },
        { $set: { reportingManager: employee._id } }
      );
    }

    await logAudit(req, "employee.created", `${employee.fullName} (${finalCode})`);
    res.status(201).json({
      message: `Employee ${finalCode} created. Welcome email ${process.env.SMTP_HOST ? "sent" : "captured in Outbox"}.`,
      employee,
      tempPassword, // shown once to admin for demo convenience
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/employees/:id  (admin/hr)
export const updateEmployee = async (req, res) => {
  try {
    const target = await Employee.findById(req.params.id).populate("user", "role");
    if (!target) return res.status(404).json({ message: "Employee not found" });
    if (req.user.role === "hr" && target.user?.role === "admin")
      return res.status(403).json({ message: "Only an admin can edit an administrator's record" });

    // undefined means "leave the reporting lines untouched"; an empty array
    // explicitly removes every direct report from this manager.
    const reportIds = req.body.reportIds === undefined ? undefined : normalizeReportIds(req.body.reportIds);
    if (reportIds !== undefined) {
      if (target.user?.role !== "manager")
        return res.status(400).json({ message: "Direct reports can only be assigned to a manager account" });
      if (reportIds.includes(String(target._id)))
        return res.status(400).json({ message: "A manager cannot report to themselves" });

      const reportError = await validateReportIds(reportIds);
      if (reportError) return res.status(400).json({ message: reportError });

      // Do not allow a manager's own manager (or anyone above them) to become
      // their direct report, which would create an endless reporting loop.
      let cursor = target;
      const visited = new Set([String(target._id)]);
      while (cursor?.reportingManager) {
        const managerId = String(cursor.reportingManager);
        if (reportIds.includes(managerId))
          return res.status(400).json({ message: "That employee is already above this manager in the reporting chain" });
        if (visited.has(managerId)) break;
        visited.add(managerId);
        cursor = await Employee.findById(managerId).select("reportingManager");
      }
    }

    const allowed = [
      "fullName", "dateOfBirth", "gender", "phone", "address", "department", "designation",
      "joiningDate", "employmentType", "status", "baseSalary", "emergencyContact", "reportingManager",
      "skills",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    });
    if (updates.skills !== undefined) updates.skills = normalizeSkills(updates.skills);
    // An empty salary field means "do not change it". Number("") is 0, so a
    // cleared field must not silently set the salary to zero.
    if (updates.baseSalary === "" || updates.baseSalary === null) delete updates.baseSalary;

    let finalDepartment = updates.department ?? target.department;
    if (updates.department && updates.department !== target.department) {
      const dept = await Department.findOne({ name: updates.department, isActive: true });
      if (!dept && (await Department.countDocuments()) > 0)
        return res.status(400).json({ message: "Select an active department from the list" });
      if (dept) {
        finalDepartment = dept.name;
        updates.department = dept.name;
      }
    }

    // Changing either side of the pair must leave the employee on a designation
    // that actually belongs to their department.
    if (updates.department !== undefined || updates.designation !== undefined) {
      const designationCheck = await validateEmployeeDesignation(
        updates.designation ?? target.designation,
        finalDepartment
      );
      if (designationCheck.error)
        return res.status(400).json({ message: designationCheck.error });
      updates.designation = designationCheck.designation.title;
    }

    const employee = await Employee.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!employee) return res.status(404).json({ message: "Employee not found" });

    if (reportIds !== undefined) {
      // Unassign anyone who was removed from the team, then attach the selected
      // employees. A selected employee is re-parented from any previous manager.
      await Employee.updateMany(
        { reportingManager: target._id, _id: { $nin: reportIds } },
        { $unset: { reportingManager: 1 } }
      );
      if (reportIds.length) {
        await Employee.updateMany(
          { _id: { $in: reportIds } },
          { $set: { reportingManager: target._id } }
        );
      }
    }

    await logAudit(
      req,
      "employee.updated",
      `${employee.fullName} (${employee.employeeCode})`,
      reportIds !== undefined ? `${reportIds.length} direct report(s)` : null
    );
    res.json({ message: "Employee updated", employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/employees/:id/deactivate (admin/hr)
export const toggleEmployeeStatus = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) return res.status(404).json({ message: "Employee not found" });

    const user = await User.findById(employee.user);
    if (user && String(user._id) === String(req.user._id))
      return res.status(400).json({ message: "You cannot deactivate your own account" });
    // HR can manage staff, but never another HR colleague or an administrator.
    if (req.user.role === "hr" && user && ["admin", "hr"].includes(user.role))
      return res.status(403).json({ message: "HR cannot change the status of an admin or HR account" });
    if (user) {
      user.isActive = !user.isActive;
      await user.save();
    }
    employee.status = user?.isActive ? "active" : "resigned";
    await employee.save();

    await logAudit(req, user?.isActive ? "employee.activated" : "employee.deactivated", employee.fullName);
    res.json({ message: `Employee ${user?.isActive ? "activated" : "deactivated"}`, employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/employees/me/photo — self-service profile picture
// Stored on disk under /uploads and exposed through the existing static mount.
export const uploadMyPhoto = async (req, res) => {
  try {
    const employee = req.user.employee ? await Employee.findById(req.user.employee) : null;
    if (!employee) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(404).json({ message: "Your account is not linked to an employee record" });
    }
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });

    const previous = employee.profilePhoto?.url;
    employee.profilePhoto = { url: `/uploads/${req.file.filename}`, publicId: req.file.filename };
    await employee.save();
    removeUploadedFile(previous);

    await logAudit(req, "employee.photoUpdated", employee.fullName);
    res.json({ message: "Profile picture updated", employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/employees/me/cv — self-service CV / résumé (PDF or Word, 5 MB)
export const uploadMyCv = async (req, res) => {
  try {
    const employee = req.user.employee ? await Employee.findById(req.user.employee) : null;
    if (!employee) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(404).json({ message: "Your account is not linked to an employee record" });
    }
    if (!req.file) return res.status(400).json({ message: "No CV uploaded" });

    const previous = employee.cv?.url;
    employee.cv = {
      url: `/uploads/${req.file.filename}`,
      name: req.file.originalname,
      uploadedAt: new Date(),
    };
    await employee.save();
    removeUploadedFile(previous);

    await logAudit(req, "employee.cvUpdated", employee.fullName, req.file.originalname);
    res.json({ message: "CV uploaded", employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/employees/:id/documents (admin/hr + employee for own docs)
export const uploadDocument = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) return res.status(404).json({ message: "Employee not found" });

    // Employees upload only to their own record; managers cannot attach
    // documents to their team; admin/HR manage official documents.
    const own = String(employee._id) === String(req.user.employee);
    if (!own && !isOrgWide(req.user.role))
      return res.status(403).json({ message: "You can only upload documents to your own record" });

    if (!req.file) return res.status(400).json({ message: "No file uploaded" });
    employee.documents.push({
      name: req.body.name || req.file.originalname,
      url: `/uploads/${req.file.filename}`,
      publicId: req.file.filename || null,
    });
    await employee.save();

    await logAudit(req, "employee.documentUploaded", employee.fullName, req.body.name);
    res.status(201).json({ message: "Document uploaded", employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/announcements (admin/hr/manager)
// Admin and HR broadcast to the whole organisation; a manager reaches exactly
// the employees assigned to them, whichever departments those people sit in.
export const sendAnnouncement = async (req, res) => {
  try {
    const { title, body } = req.body;
    if (!title || !body) return res.status(400).json({ message: "Title and body are required" });

    let users;
    let scope;
    if (req.user.role === "manager") {
      const teamIds = await managerScopeIds(req.user.employee);
      if (!teamIds.length)
        return res.status(400).json({ message: "No employees are assigned to you yet" });

      users = await User.find({
        employee: { $in: teamIds },
        isActive: true,
        _id: { $ne: req.user._id },
      });
      scope = `your ${users.length} assigned employee${users.length === 1 ? "" : "s"}`;
    } else {
      users = await User.find({ isActive: true, _id: { $ne: req.user._id } });
      scope = "all active users";
    }

    await Promise.all(users.map((u) => sendEmail("announcement", u.email, { fullName: u.name }, { title, body })));

    await notifyMany(
      users.map((u) => u._id),
      title,
      body,
      "announcement",
      "/app/notifications"
    );

    await logAudit(req, "announcement.sent", title, scope);
    res.json({ message: `Announcement sent to ${users.length} user(s) — ${scope}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
