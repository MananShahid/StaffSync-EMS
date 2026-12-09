import Complaint from "../models/Complaint.js";
import { notify, logAudit } from "../utils/helpers.js";
import { validationMessage } from "../utils/validation.js";

const APPROVER_ROLES = new Set(["admin", "hr"]);
// Read from the schema so the list can never drift from the stored values.
const CATEGORIES = Complaint.schema.path("category").enumValues;

// POST /api/complaints  — any authenticated employee can submit
export const submitComplaint = async (req, res) => {
  try {
    const employeeId = req.user.employee;
    if (!employeeId) return res.status(400).json({ message: "No employee profile linked" });

    const {
      confidential,
      category,
      title,
      description,
      relatedReportId,
    } = req.body;

    if (!category)
      return res.status(400).json({ message: "Category is required" });
    if (!CATEGORIES.includes(category))
      return res.status(400).json({
        message: `category must be one of: ${CATEGORIES.join(", ")}`,
      });
    if (!title || !title.trim())
      return res.status(400).json({ message: "Title is required" });
    if (!description || !description.trim())
      return res.status(400).json({ message: "Description is required" });

    const Employee = (await import("../models/Employee.js")).default;
    const employee = await Employee.findById(employeeId).select(
      "fullName employeeCode"
    );
    if (!employee)
      return res.status(400).json({ message: "No employee profile linked" });

    // If the employee links a progress report, verify they own it (soft check)
    if (relatedReportId) {
      const ProgressReport = (await import("../models/ProgressReport.js")).default;
      const report = await ProgressReport.findById(relatedReportId);
      if (!report)
        return res.status(400).json({ message: "Progress report not found" });
      if (String(report.employee) !== String(employeeId))
        return res
          .status(403)
          .json({ message: "You can only link your own progress report" });
    }

    const complaint = await Complaint.create({
      employee: employeeId,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      confidential: !!confidential,
      category,
      title: title.trim(),
      description: description.trim(),
      relatedReportId: relatedReportId || null,
    });

    // Notify admin + HR inboxes
    const User = (await import("../models/User.js")).default;
    const recipients = await User.find({
      role: { $in: ["admin", "hr"] },
      isActive: true,
    }).select("_id");

    for (const r of recipients) {
      await notify(
        r._id,
        "New complaint submitted",
        `${employee.fullName} (${employee.employeeCode}) submitted a ${
          confidential ? "confidential" : "standard"
        } complaint: ${title}`,
        "system",
        "/app/complaints"
      );
    }

    await logAudit(
      req,
      "complaint.submitted",
      `${employee.fullName} — ${title.slice(0, 60)}`,
      JSON.stringify({ category, confidential })
    );

    res.status(201).json({
      message: "Complaint submitted" + (confidential ? " (confidential)" : ""),
      complaint,
    });
  } catch (err) {
    const invalid = validationMessage(err);
    if (invalid) return res.status(400).json({ message: invalid });
    res.status(500).json({ message: err.message });
  }
};

// GET /api/complaints  — admin/HR only: full list with status filter
export const listComplaints = async (req, res) => {
  try {
    if (!APPROVER_ROLES.has(req.user.role))
      return res.status(403).json({ message: "You do not have permission" });

    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const complaints = await Complaint.find(filter)
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ complaints });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/complaints/me  — the submitting employee sees only their own
export const myComplaints = async (req, res) => {
  try {
    const employeeId = req.user.employee;
    if (!employeeId) return res.json({ complaints: [] });

    const complaints = await Complaint.find({ employee: employeeId })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ complaints });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/complaints/:id  — admin/HR updates status + internal notes + resolution
export const updateComplaint = async (req, res) => {
  try {
    if (!APPROVER_ROLES.has(req.user.role))
      return res.status(403).json({ message: "You do not have permission" });

    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: "Complaint not found" });

    const { status, internalNotes } = req.body;

    if (status) {
      if (!["submitted", "acknowledged", "under-review", "resolved", "closed"].includes(status))
        return res.status(400).json({ message: "Invalid status" });
      complaint.status = status;
    }

    if (internalNotes !== undefined) {
      complaint.internalNotes = internalNotes.trim();
    }

    if (status === "resolved" || status === "closed") {
      complaint.resolvedBy = req.user._id;
      complaint.resolvedAt = new Date();
    } else {
      // Clear resolution when moving back to an earlier state
      if (status === "submitted" || status === "acknowledged" || status === "under-review") {
        complaint.resolvedBy = null;
        complaint.resolvedAt = null;
      }
    }

    await complaint.save();

    // Notify the employee about the status change
    const User = (await import("../models/User.js")).default;
    const empUser = await User.findOne({ employee: complaint.employee }).select("_id");
    if (empUser) {
      await notify(
        empUser._id,
        `Complaint ${status}`,
        `Your complaint "${complaint.title}" has been marked as ${status}.`,
        "system",
        "/app/complaints"
      );
    }

    await logAudit(
      req,
      "complaint.updated",
      complaint._id,
      JSON.stringify({ status, internalNotesSet: !!internalNotes })
    );

    res.json({ message: `Complaint marked as ${status}`, complaint });
  } catch (err) {
    const invalid = validationMessage(err);
    if (invalid) return res.status(400).json({ message: invalid });
    res.status(500).json({ message: err.message });
  }
};
