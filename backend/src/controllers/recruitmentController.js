import crypto from "crypto";
import Candidate from "../models/Candidate.js";
import Department from "../models/Department.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import {
  createEmployeeWithAccount,
  logAudit,
  validateEmployeeDesignation,
} from "../utils/helpers.js";
import { validationMessage } from "../utils/validation.js";

const STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected"];

// GET /api/recruitment/candidates?stage=&q=  (admin/hr)
export const listCandidates = async (req, res) => {
  try {
    const filter = {};
    if (req.query.stage && STAGES.includes(req.query.stage)) filter.stage = req.query.stage;
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ fullName: rx }, { email: rx }, { position: rx }, { department: rx }];
    }

    const candidates = await Candidate.find(filter)
      .populate("hiredEmployee", "fullName employeeCode")
      .sort({ createdAt: -1 });
    res.json({ candidates, stages: STAGES });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/recruitment/candidates  (admin/hr)
export const createCandidate = async (req, res) => {
  try {
    const { fullName, email, position, department, phone, source, expectedSalary, notes } = req.body;
    if (!fullName || !email || !position)
      return res.status(400).json({ message: "Name, email and position are required" });

    const existing = await Candidate.findOne({
      email: String(email).toLowerCase(),
      stage: { $nin: ["hired", "rejected"] },
    });
    if (existing) return res.status(409).json({ message: "An active candidate with this email already exists" });

    if (department && (await Department.countDocuments()) > 0) {
      const dept = await Department.findOne({ name: department, isActive: true });
      if (!dept) return res.status(400).json({ message: "Select an active department from the list" });
    }

    const candidate = await Candidate.create({
      fullName,
      email,
      phone,
      position,
      department,
      source,
      expectedSalary: expectedSalary === "" || expectedSalary == null ? undefined : Number(expectedSalary),
      notes,
      createdBy: req.user._id,
    });

    await logAudit(req, "candidate.created", `${candidate.fullName} — ${candidate.position}`);
    res.status(201).json({ message: "Candidate added to the pipeline", candidate });
  } catch (err) {
    const invalid = validationMessage(err);
    if (invalid) return res.status(400).json({ message: invalid });
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/recruitment/candidates/:id  (admin/hr)
export const updateCandidate = async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) return res.status(404).json({ message: "Candidate not found" });

    const { fullName, email, phone, position, department, source, expectedSalary, notes, stage } = req.body;
    if (stage !== undefined) {
      if (!STAGES.includes(stage)) return res.status(400).json({ message: "Invalid pipeline stage" });
      if (candidate.stage === "hired" && stage !== "hired")
        return res.status(409).json({ message: "A hired candidate cannot be moved back in the pipeline" });
      if (stage === "hired")
        return res.status(400).json({ message: "Use the hire action to convert a candidate into an employee" });
    }
    if (department && (await Department.countDocuments()) > 0) {
      const dept = await Department.findOne({ name: department, isActive: true });
      if (!dept) return res.status(400).json({ message: "Select an active department from the list" });
    }

    if (fullName !== undefined) candidate.fullName = fullName;
    if (email !== undefined) candidate.email = email;
    if (phone !== undefined) candidate.phone = phone;
    if (position !== undefined) candidate.position = position;
    if (department !== undefined) candidate.department = department;
    if (source !== undefined) candidate.source = source;
    if (expectedSalary !== undefined)
      candidate.expectedSalary = expectedSalary === "" ? undefined : Number(expectedSalary);
    if (notes !== undefined) candidate.notes = notes;
    if (stage !== undefined) candidate.stage = stage;

    await candidate.save();
    await logAudit(req, "candidate.updated", `${candidate.fullName}${stage ? ` → ${stage}` : ""}`);
    res.json({ message: "Candidate updated", candidate });
  } catch (err) {
    const invalid = validationMessage(err);
    if (invalid) return res.status(400).json({ message: invalid });
    res.status(500).json({ message: err.message });
  }
};

// POST /api/recruitment/candidates/:id/hire  (admin/hr)
// Converts the candidate into an employee account with a temporary password.
export const hireCandidate = async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) return res.status(404).json({ message: "Candidate not found" });
    if (candidate.stage === "hired")
      return res.status(409).json({ message: "This candidate has already been hired" });

    const { department, designation, baseSalary, joiningDate, reportingManagerCode } = req.body;
    const deptName = department || candidate.department;
    if (!deptName) return res.status(400).json({ message: "Department is required to hire" });
    let departmentRecord = null;
    if ((await Department.countDocuments()) > 0) {
      departmentRecord = await Department.findOne({ name: deptName, isActive: true });
      if (!departmentRecord)
        return res.status(400).json({ message: "Select an active department from the list" });
    }
    const resolvedDepartment = departmentRecord?.name || String(deptName).trim();
    const designationCheck = await validateEmployeeDesignation(
      designation || candidate.position,
      resolvedDepartment
    );
    if (designationCheck.error)
      return res.status(400).json({ message: designationCheck.error });

    // An empty salary field means "use the expected salary", not zero.
    const salary = Number(baseSalary === "" || baseSalary == null ? (candidate.expectedSalary ?? 0) : baseSalary);
    if (!(salary > 0)) return res.status(400).json({ message: "Base salary is required to hire" });

    const email = candidate.email.toLowerCase();
    if (await User.findOne({ email })) return res.status(409).json({ message: "A user with this email already exists" });

    // Sequential employee code, same scheme as the Employees page.
    const count = await Employee.countDocuments();
    const employeeCode = `EMP-${String(count + 1).padStart(3, "0")}`;
    const codeTaken = await Employee.findOne({ employeeCode });
    const finalCode = codeTaken ? `EMP-${Date.now().toString().slice(-5)}` : employeeCode;

    const tempPassword = crypto.randomBytes(4).toString("hex");
    const { employee } = await createEmployeeWithAccount(
      {
        fullName: candidate.fullName,
        email,
        phone: candidate.phone,
        department: resolvedDepartment,
        designation: designationCheck.designation.title,
        baseSalary: salary,
        joiningDate: joiningDate || new Date(),
        employmentType: "full-time",
        reportingManagerCode,
        employeeCode: finalCode,
        role: "employee",
      },
      tempPassword
    );

    candidate.stage = "hired";
    candidate.hiredEmployee = employee._id;
    candidate.hiredAt = new Date();
    await candidate.save();

    await logAudit(req, "candidate.hired", `${candidate.fullName} → ${finalCode} (${deptName})`);
    res.status(201).json({
      message: `${candidate.fullName} hired as ${finalCode}. Welcome email captured in Outbox.`,
      candidate,
      employee,
      tempPassword, // shown once so HR can hand over credentials in the demo
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/recruitment/candidates/:id  (admin/hr)
export const deleteCandidate = async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) return res.status(404).json({ message: "Candidate not found" });
    if (candidate.stage === "hired")
      return res.status(409).json({ message: "Hired candidates are kept as a recruitment record" });

    await candidate.deleteOne();
    await logAudit(req, "candidate.deleted", `${candidate.fullName} — ${candidate.position}`);
    res.json({ message: "Candidate removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
