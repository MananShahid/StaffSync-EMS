import AppraisalRequest from "../models/AppraisalRequest.js";
import { notify, logAudit } from "../utils/helpers.js";
import { managerScopeIds } from "../utils/access.js";

const APPROVER_ROLES = new Set(["admin", "hr", "manager"]);

// POST /api/appraisals  — employee submits an appraisal request referencing a progress report
export const submitAppraisal = async (req, res) => {
  try {
    const employeeId = req.user.employee;
    if (!employeeId) return res.status(400).json({ message: "No employee profile linked" });

    const { report, reportPeriod, selfAssessment, requestedMeetingDate } = req.body;

    if (!report)
      return res.status(400).json({ message: "A progress report is required" });

    // Verify the employee owns the referenced report
    const ProgressReport = (await import("../models/ProgressReport.js")).default;
    const progressReport = await ProgressReport.findById(report);
    if (!progressReport)
      return res.status(404).json({ message: "Progress report not found" });
    if (String(progressReport.employee) !== String(employeeId))
      return res
        .status(403)
        .json({ message: "You can only request an appraisal for your own report" });

    const Employee = (await import("../models/Employee.js")).default;
    const employee = await Employee.findById(employeeId).select(
      "fullName employeeCode"
    );
    if (!employee)
      return res.status(400).json({ message: "No employee profile linked" });

    const appraisal = await AppraisalRequest.create({
      employee: employeeId,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      report: progressReport._id,
      reportPeriod: reportPeriod || progressReport.period,
      selfAssessment: (selfAssessment || "").trim(),
      requestedMeetingDate:
        requestedMeetingDate || progressReport.period + "-01",
    });

    // Notify approvers (admin, HR, and the employee's reporting manager if any)
    const User = (await import("../models/User.js")).default;

    const recipients = new Set();
    const byRole = await User.find({ role: { $in: ["admin", "hr"] }, isActive: true });
    for (const r of byRole) recipients.add(r._id);

    // Include the reporting manager's *user* account (not the employee id).
    const empRecord = await Employee.findById(employeeId)
      .select("reportingManager")
      .populate("reportingManager", "user");
    if (empRecord?.reportingManager?.user) {
      recipients.add(empRecord.reportingManager.user);
    }

    for (const r of recipients) {
      await notify(
        r._id,
        "Appraisal request submitted",
        `${employee.fullName} (${employee.employeeCode}) requested an appraisal based on their ${reportPeriod || progressReport.period} progress report.`,
        "system",
        "/app/appraisals"
      );
    }

    await logAudit(
      req,
      "appraisal.submitted",
      `${employee.fullName} — ${reportPeriod || progressReport.period}`,
      JSON.stringify({ report: progressReport._id })
    );

    res.status(201).json({
      message: "Appraisal request submitted",
      appraisal,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/appraisals  — approvers (admin/HR/manager) list all
export const listAppraisals = async (req, res) => {
  try {
    if (!APPROVER_ROLES.has(req.user.role))
      return res.status(403).json({ message: "You do not have permission" });

    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    // Managers review only their own department + direct reports.
    if (req.user.role === "manager") {
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    }

    const filings = await AppraisalRequest.find(filter)
      .populate("employee", "fullName employeeCode department designation")
      .populate("report", "period summary source")
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ filings });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/appraisals/me  — the employee's own requests
export const myAppraisals = async (req, res) => {
  try {
    const employeeId = req.user.employee;
    if (!employeeId) return res.json({ filings: [] });

    const filings = await AppraisalRequest.find({ employee: employeeId })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ filings });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/appraisals/:id  — approver schedules / completes / cancels
export const updateAppraisal = async (req, res) => {
  try {
    if (!APPROVER_ROLES.has(req.user.role))
      return res.status(403).json({ message: "You do not have permission" });

    const appraisal = await AppraisalRequest.findById(req.params.id);
    if (!appraisal) return res.status(404).json({ message: "Appraisal request not found" });

    if (req.user.role === "manager") {
      const scope = await managerScopeIds(req.user.employee);
      if (!scope.some((id) => String(id) === String(appraisal.employee)))
        return res.status(403).json({ message: "This appraisal belongs to another team" });
    }

    const { status, approverNotes, scheduledMeetingDate } = req.body;

    if (status) {
      if (!["submitted", "scheduled", "completed", "cancelled"].includes(status))
        return res.status(400).json({ message: "Invalid status" });
      appraisal.status = status;
    }

    if (approverNotes !== undefined) {
      appraisal.approverNotes = (approverNotes || "").trim();
    }

    if (scheduledMeetingDate !== undefined) {
      appraisal.requestedMeetingDate =
        scheduledMeetingDate || appraisal.requestedMeetingDate;
    }

    if (status === "scheduled") {
      appraisal.scheduledBy = req.user._id;
      appraisal.scheduledAt = new Date();
    }

    if (status === "completed") {
      appraisal.completedBy = req.user._id;
      appraisal.completedAt = new Date();
    } else if (status === "cancelled") {
      appraisal.completedBy = null;
      appraisal.completedAt = null;
    }

    if (status === "submitted") {
      appraisal.scheduledBy = null;
      appraisal.scheduledAt = null;
      appraisal.completedBy = null;
      appraisal.completedAt = null;
    }

    await appraisal.save();

    // Notify the employee about the status change
    const User = (await import("../models/User.js")).default;
    const empUser = await User.findOne({ employee: appraisal.employee }).select("_id");
    if (empUser) {
      await notify(
        empUser._id,
        `Appraisal ${status}`,
        `Your appraisal request for ${appraisal.reportPeriod} has been marked as ${status}.`,
        "system",
        "/app/appraisals"
      );
    }

    await logAudit(
      req,
      "appraisal.updated",
      appraisal._id,
      JSON.stringify({ status })
    );

    res.json({ message: `Appraisal marked as ${status}`, appraisal });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
