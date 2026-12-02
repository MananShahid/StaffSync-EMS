import WfhRequest from "../models/WfhRequest.js";
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import { sendEmail, notify, logAudit } from "../utils/helpers.js";
import { loadPolicy, isWorkingDay } from "../utils/policy.js";
import { managerTeamFilter, reportingManagerUser } from "../utils/access.js";

// POST /api/attendance/wfh-request  — employee applies
//
// The request is sent to the reporting manager, HR and the admin at the same
// time. The manager's approval is stage 1 only; HR/admin give the final
// decision, so the request stays "pending" until then.
export const requestWfh = async (req, res) => {
  try {
    const { date, reason } = req.body;
    if (!date || !reason)
      return res.status(400).json({ message: "Date and reason are required" });
    const policy = await loadPolicy();
    if (!isWorkingDay(date, policy.weekendDays))
      return res.status(400).json({ message: "WFH can only be requested for a working day" });

    const today = new Date().toISOString().slice(0, 10);
    if (date < today)
      return res.status(400).json({ message: "WFH requests cannot be made for past dates" });

    const employee = await Employee.findById(req.user.employee);
    if (!employee) return res.status(400).json({ message: "No employee profile linked" });

    // No overlapping pending/approved request for the same day
    const overlap = await WfhRequest.findOne({
      employee: employee._id,
      date,
      status: { $in: ["pending", "approved"] },
    });
    if (overlap)
      return res.status(409).json({ message: "You already have a WFH request for this day" });

    // Also check the attendance record for that day isn't already leave/absent/etc.
    const existingAtt = await Attendance.findOne({ employee: employee._id, date });
    if (existingAtt && ["leave", "absent", "holiday", "weekend"].includes(existingAtt.status))
      return res.status(400).json({ message: "Cannot request WFH on a day already marked as leave/absent" });

    const manager = await reportingManagerUser(employee);

    const wfh = await WfhRequest.create({
      employee: employee._id,
      date,
      reason,
      managerApproval: {
        status: manager ? "pending" : "not_required",
        manager: manager?._id || null,
      },
    });

    // Update the attendance record for that day to reflect the request
    await Attendance.findOneAndUpdate(
      { employee: employee._id, date },
      {
        $setOnInsert: { employee: employee._id, date },
        $set: { status: "workFromHome", wfhStatus: "requested", wfhRequest: wfh._id },
      },
      { upsert: true, new: true }
    );

    // Manager (stage 1) + every active HR/admin (final stage) hear about it now.
    const recipients = new Map();
    if (manager) recipients.set(String(manager._id), manager);
    const finalApprovers = await User.find({
      role: { $in: ["hr", "admin"] },
      isActive: true,
      _id: { $ne: req.user._id },
    }).select("_id name");
    for (const approver of finalApprovers) recipients.set(String(approver._id), approver);

    for (const approver of recipients.values()) {
      await notify(
        approver._id,
        "New WFH request",
        `${employee.fullName} requested work from home on ${date} — manager acknowledgement first, then HR/admin final approval`,
        "system",
        "/app/wfh-approvals"
      );
    }

    res.status(201).json({ message: "Work from home request submitted for approval", wfh });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/wfh/me — employee's own WFH request history + today status
export const myWfh = async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [todayRecord, requests] = await Promise.all([
      Attendance.findOne({ employee: req.user.employee, date: today }),
      WfhRequest.find({ employee: req.user.employee })
        .sort({ date: -1, createdAt: -1 })
        .populate("decidedBy", "name")
        .populate("managerApproval.manager", "name")
        .populate("managerApproval.decidedBy", "name"),
    ]);

    res.json({ today: todayRecord || null, requests });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/attendance/wfh/:id/decide  { decision: "approve"|"reject", note }  (approvers)
//
// Stage 1 — the requester's manager acknowledges. Approval keeps the request
// pending and notifies HR/admin; rejection ends it.
// Stage 2 — HR/admin give the final decision and the attendance row follows it.
export const decideWfh = async (req, res) => {
  try {
    const { decision, note } = req.body;
    if (!["approve", "reject"].includes(decision))
      return res.status(400).json({ message: "decision must be approve or reject" });

    const wfh = await WfhRequest.findById(req.params.id).populate("employee");
    if (!wfh) return res.status(404).json({ message: "WFH request not found" });

    const employee = wfh.employee;

    // Approvers (admin/HR/manager) raise their own requests too — but nobody
    // signs off on their own time off.
    if (String(employee?._id) === String(req.user.employee))
      return res.status(403).json({ message: "You cannot decide your own WFH request" });

    const managerStage =
      req.user.role === "manager" &&
      (String(wfh.managerApproval?.manager || "") === String(req.user._id) ||
        (employee?.reportingManager && String(employee.reportingManager) === String(req.user.employee)));
    const finalStage = req.user.role === "hr" || req.user.role === "admin";

    if (!managerStage && !finalStage)
      return res
        .status(403)
        .json({ message: "This request is waiting for the employee's manager, HR or an administrator" });

    if (wfh.status !== "pending")
      return res.status(409).json({ message: `This request was already ${wfh.status}` });

    // ---------- Stage 1: manager acknowledgement (not final) ----------
    if (managerStage) {
      if (wfh.managerApproval?.status === "approved")
        return res.status(409).json({
          message: "You already approved this request — it is waiting for HR/admin final approval",
        });

      const now = new Date();
      wfh.managerApproval = {
        manager: wfh.managerApproval?.manager || req.user._id,
        decidedBy: req.user._id,
        decidedAt: now,
        note: note || "",
        status: decision === "approve" ? "approved" : "rejected",
      };

      if (decision === "reject") {
        wfh.status = "rejected";
        wfh.decidedBy = req.user._id;
        wfh.decidedAt = now;
        wfh.decisionNote = note || "";

        // The request is over: the employee is expected in the office again.
        await Attendance.findOneAndUpdate(
          { employee: employee._id, date: wfh.date },
          { $set: { status: "present", wfhStatus: "rejected" }, $unset: { wfhRequest: 1 } },
          { upsert: true }
        );
      }
      await wfh.save();

      if (employee.user) {
        const empUser = await User.findById(employee.user);
        if (empUser) {
          if (decision === "approve") {
            await notify(
              empUser._id,
              "Manager approved your WFH request",
              `Your work from home request for ${wfh.date} was approved by ${req.user.name}. HR/admin final approval is pending.`,
              "system",
              "/app/my-attendance"
            );
          } else {
            await sendEmail("wfhRejected", empUser.email, employee, wfh);
            await notify(
              empUser._id,
              "WFH request rejected",
              `Your work from home request for ${wfh.date} was rejected by ${req.user.name}${note ? ` — ${note}` : ""}`,
              "system",
              "/app/my-attendance"
            );
          }
        }
      }

      // HR/admin get the final-approval job, and see the manager's decision.
      const finals = await User.find({
        role: { $in: ["hr", "admin"] },
        isActive: true,
        _id: { $ne: req.user._id },
      }).select("_id name");
      for (const final of finals) {
        if (String(final._id) === String(employee.user)) continue;
        await notify(
          final._id,
          decision === "approve" ? "Manager approved WFH — final decision needed" : "WFH rejected by manager",
          `${employee.fullName}'s work from home request for ${wfh.date} was ${
            decision === "approve" ? "approved by" : "rejected by"
          } ${req.user.name}`,
          "system",
          "/app/wfh-approvals"
        );
      }

      await logAudit(
        req,
        decision === "approve" ? "wfh.manager_approved" : "wfh.manager_rejected",
        `${employee.fullName} — ${wfh.date}: ${wfh.reason.slice(0, 40)}`,
        decision === "approve" ? "forwarded to HR/admin for final approval" : "request ended"
      );

      return res.json({
        message:
          decision === "approve"
            ? "Manager approval recorded — the request is now waiting for HR/admin final approval"
            : "WFH request rejected",
        wfh,
      });
    }

    // ---------- Stage 2: final HR/admin decision ----------
    if (decision === "approve") {
      wfh.status = "approved";
      wfh.decidedBy = req.user._id;
      wfh.decidedAt = new Date();
      wfh.decisionNote = note || "";
      await wfh.save();

      // Promote the attendance record: remote day, no clock times needed
      await Attendance.findOneAndUpdate(
        { employee: employee._id, date: wfh.date },
        {
          $set: {
            status: "workFromHome",
            wfhStatus: "approved",
            wfhRequest: wfh._id,
            note: (await Attendance.findOne({ employee: employee._id, date: wfh.date }))?.note || "",
          },
        },
        { upsert: true }
      );

      // Notify the employee
      if (employee.user) {
        const empUser = await User.findById(employee.user);
        if (empUser) {
          await sendEmail("wfhApproved", empUser.email, employee, wfh);
          await notify(
            empUser._id,
            "WFH approved ✅",
            `Your work from home request for ${wfh.date} was approved (final decision by ${req.user.name})`,
            "system",
            "/app/my-attendance"
          );
        }
      }

      await logAudit(
        req,
        "wfh.approved",
        `${employee.fullName} — ${wfh.date}: ${wfh.reason.slice(0, 40)}`,
        `final ${req.user.role} decision; manager stage: ${wfh.managerApproval?.status || "not recorded"}`
      );
    } else {
      wfh.status = "rejected";
      wfh.decidedBy = req.user._id;
      wfh.decidedAt = new Date();
      wfh.decisionNote = note || "";
      await wfh.save();

      // Revert attendance row to default present (employee still expected in office)
      await Attendance.findOneAndUpdate(
        { employee: employee._id, date: wfh.date },
        {
          $set: { status: "present", wfhStatus: "rejected" },
          $unset: { wfhRequest: 1 },
        },
        { upsert: true }
      );

      if (employee.user) {
        const empUser = await User.findById(employee.user);
        if (empUser) {
          await sendEmail("wfhRejected", empUser.email, employee, wfh);
          await notify(
            empUser._id,
            "WFH request rejected",
            `Your work from home request for ${wfh.date} was rejected${note ? ` — ${note}` : ""} (final decision by ${req.user.name})`,
            "system",
            "/app/my-attendance"
          );
        }
      }

      await logAudit(
        req,
        "wfh.rejected",
        `${employee.fullName} — ${wfh.date}: ${wfh.reason.slice(0, 40)}`,
        `final ${req.user.role} decision; manager stage: ${wfh.managerApproval?.status || "not recorded"}`
      );
    }

    // Close the loop with the manager who acknowledged the request.
    if (wfh.managerApproval?.manager) {
      const manager = await User.findById(wfh.managerApproval.manager);
      if (manager && String(manager._id) !== String(req.user._id)) {
        await notify(
          manager._id,
          `WFH ${wfh.status}`,
          `${employee.fullName}'s work from home request for ${wfh.date} was finally ${wfh.status} by ${req.user.name}`,
          "system",
          "/app/wfh-approvals"
        );
      }
    }

    res.json({ message: `WFH request ${wfh.status}`, wfh });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/attendance/wfh/:id/cancel  — employee cancels their own pending request
export const cancelWfh = async (req, res) => {
  try {
    const wfh = await WfhRequest.findById(req.params.id);
    if (!wfh) return res.status(404).json({ message: "WFH request not found" });
    if (String(wfh.employee) !== String(req.user.employee))
      return res.status(403).json({ message: "You can only cancel your own request" });
    if (wfh.status !== "pending")
      return res.status(409).json({ message: `This request was already ${wfh.status} and cannot be cancelled` });

    wfh.status = "cancelled";
    await wfh.save();

    // Revert the attendance row: no longer a WFH day
    await Attendance.findOneAndUpdate(
      { employee: wfh.employee, date: wfh.date },
      {
        $set: { status: "present", wfhStatus: "cancelled" },
        $unset: { wfhRequest: 1 },
      },
      { upsert: true }
    );

    // Notify the employee
    const employee = await Employee.findById(wfh.employee);
    if (employee?.user) {
      const empUser = await User.findById(employee.user);
      if (empUser) {
        await notify(
          empUser._id,
          "WFH request cancelled",
          `Your work from home request for ${wfh.date} was cancelled`,
          "system",
          "/app/my-attendance"
        );
      }
    }

    // Tell the manager and HR/admin that the queue item is gone.
    const watchers = new Map();
    if (wfh.managerApproval?.manager) {
      const manager = await User.findById(wfh.managerApproval.manager).select("_id name");
      if (manager) watchers.set(String(manager._id), manager);
    }
    const finals = await User.find({ role: { $in: ["hr", "admin"] }, isActive: true }).select("_id name");
    for (const final of finals) watchers.set(String(final._id), final);
    for (const watcher of watchers.values()) {
      if (String(watcher._id) === String(req.user._id)) continue;
      await notify(
        watcher._id,
        "WFH request cancelled",
        `${employee?.fullName || "Employee"} cancelled the work from home request for ${wfh.date}`,
        "system",
        "/app/wfh-approvals"
      );
    }

    await logAudit(
      req,
      "wfh.cancelled",
      `${employee?.fullName || "employee"} — ${wfh.date}: ${wfh.reason.slice(0, 40)}`
    );

    res.json({ message: `WFH request cancelled for ${wfh.date}`, wfh });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/wfh  (approvers) — list all requests, with optional status filter
export const listWfh = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    // Managers only see their direct reports; HR/admin see the whole queue.
    if (req.user.role === "manager") {
      const team = await Employee.find(managerTeamFilter(req.user.employee)).select("_id");
      filter.employee = { $in: team.map((t) => t._id) };
    }

    const requests = await WfhRequest.find(filter)
      .populate({
        path: "employee",
        select: "fullName employeeCode department reportingManager",
      })
      .populate("decidedBy", "name")
      .populate("managerApproval.manager", "name")
      .populate("managerApproval.decidedBy", "name")
      .sort({ date: 1, createdAt: -1 })
      .lean();

    // Older records predate the manager stage: derive it from the reporting
    // line so the queue still shows an accurate first stage.
    for (const request of requests) {
      if (!request.managerApproval?.status) {
        request.managerApproval = { status: request.employee?.reportingManager ? "pending" : "not_required" };
      }
    }

    // `me` lets the client hide approve/reject on the approver's own request
    // (the decide endpoint refuses self-approval anyway).
    res.json({ requests, me: req.user.employee || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
