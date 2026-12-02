import Leave from "../models/Leave.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import { sendEmail, notify, logAudit } from "../utils/helpers.js";
import { managerScopeIds, reportingManagerUser } from "../utils/access.js";
import { getBalance, leaveYear, attachBalances } from "../utils/leaveBalances.js";
import { loadPolicy, isWorkingDay } from "../utils/policy.js";

const localDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// A pending request cannot be decided after its leave has started.
const deadlinePassed = (leave) => leave.status === "pending" && leave.fromDate < localDateKey();

// POST /api/leave  — employee applies
//
// The request goes to the reporting manager, HR and the admin at the same time.
// The manager's approval is stage 1 only: it forwards the request to HR/admin,
// who give the final decision. `status` therefore stays "pending" until stage 2.
export const applyLeave = async (req, res) => {
  try {
    const { type, fromDate, toDate, reason } = req.body;
    if (!type || !fromDate || !toDate || !reason)
      return res.status(400).json({ message: "All fields are required" });

    const today = new Date().toISOString().slice(0, 10);
    if (fromDate < today) return res.status(400).json({ message: "Leave cannot start in the past" });
    if (toDate < fromDate) return res.status(400).json({ message: "End date cannot be before start date" });

    // Business-day count (skips the admin-configured weekend days)
    const policy = await loadPolicy();
    const days = countBusinessDays(fromDate, toDate, policy.weekendDays);
    if (days <= 0) return res.status(400).json({ message: "Selected range contains no working days" });

    const employee = await Employee.findById(req.user.employee);
    if (!employee) return res.status(400).json({ message: "No employee profile linked" });

    const balanceRecord = await getBalance(employee._id, leaveYear());
    const balance = balanceRecord?.[type] ?? 0;
    if (type !== "unpaid" && days > balance)
      return res.status(400).json({
        message: `Insufficient ${type} leave balance: requested ${days}, available ${balance}`,
      });

    // No overlapping pending/approved requests
    const overlap = await Leave.findOne({
      employee: employee._id,
      status: { $in: ["pending", "approved"] },
      fromDate: { $lte: toDate },
      toDate: { $gte: fromDate },
    });
    if (overlap) return res.status(409).json({ message: "You already have a request overlapping these dates" });

    // Stage 1 approver is the reporting manager (when there is one). Requests
    // from managers/HR/admin have no manager stage and go straight to HR/admin.
    const manager = await reportingManagerUser(employee);

    const leave = await Leave.create({
      employee: employee._id,
      type,
      fromDate,
      toDate,
      days,
      reason,
      route: manager ? "manager" : "hr",
      approverUser: manager?._id || null,
      managerApproval: {
        status: manager ? "pending" : "not_required",
        manager: manager?._id || null,
      },
    });

    // Everyone who needs to see the request gets it at once: the manager (to
    // acknowledge it) and every active HR/admin user (for the final decision).
    const recipients = new Map();
    if (manager) recipients.set(String(manager._id), manager);
    const finalApprovers = await User.find({
      role: { $in: ["hr", "admin"] },
      isActive: true,
      _id: { $ne: req.user._id },
    }).select("_id email name role");
    for (const approver of finalApprovers) recipients.set(String(approver._id), approver);

    for (const approver of recipients.values()) {
      if (String(approver._id) === String(req.user._id)) continue; // never route to self
      await sendEmail("leaveRequested", approver.email, employee, {
        ...leave.toObject(),
        approverName: approver.name,
      });
      await notify(
        approver._id,
        "New leave request",
        `${employee.fullName} requested ${days} day(s) ${type} leave — manager acknowledgement first, then HR/admin final approval`,
        "leave",
        "/app/leaves"
      );
    }

    res.status(201).json({ message: "Leave request submitted for approval", leave });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/leave/me — own requests
export const myLeaves = async (req, res) => {
  try {
    const leaves = await Leave.find({ employee: req.user.employee })
      .sort({ createdAt: -1 })
      .populate("approver", "name")
      .populate("managerApproval.manager", "name")
      .populate("managerApproval.decidedBy", "name");
    res.json({
      leaves: leaves.map((leave) => ({
        ...leave.toObject(),
        deadlinePassed: deadlinePassed(leave),
      })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/leave  (admin/hr/manager) ?status=pending
// Managers see their team's requests; HR and admin see the whole queue.
export const listLeaves = async (req, res) => {
  try {
    const filter = {};
    const status = req.query.status;
    if (status === "expired") {
      // A separate expired section: still pending in the database, but its
      // start date has passed and it can no longer be decided.
      filter.status = "pending";
      filter.fromDate = { $lt: localDateKey() };
    } else if (status) {
      filter.status = status;
      // The pending queue is actionable work only; expired requests have their
      // own status filter above.
      if (status === "pending") filter.fromDate = { $gte: localDateKey() };
    }

    if (req.user.role === "manager") {
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    } else if (req.user.role === "hr") {
      // HR oversees the whole leave queue; keep the requester's own leave out.
      if (req.user.employee) filter.employee = { $ne: req.user.employee };
    }

    // `designation` + `leaveBalances` ride along so the approver can see who is
    // asking, why, and whether the balance actually covers the request.
    const leaves = await Leave.find(filter)
      .populate({
        path: "employee",
        select: "fullName employeeCode department designation profilePhoto reportingManager",
      })
      .populate("approver", "name")
      .populate("managerApproval.manager", "name")
      .populate("managerApproval.decidedBy", "name")
      .sort({ createdAt: -1 })
      .lean();

    await attachBalances(leaves);
    for (const leave of leaves) {
      leave.deadlinePassed = deadlinePassed(leave);
      // Older records predate the manager stage: derive it from the reporting
      // line so the queue still shows an accurate first stage.
      if (!leave.managerApproval?.status) {
        leave.managerApproval = { status: leave.employee?.reportingManager ? "pending" : "not_required" };
      }
    }

    // `me` lets the client hide approve/reject on the approver's own request
    // (the decide endpoint refuses self-approval anyway).
    res.json({ leaves, me: req.user.employee || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/leave/pending-count (admin/hr/manager) — badge count for the queue
export const pendingCount = async (req, res) => {
  try {
    // Expired requests stay visible in the queue for context, but they are not
    // actionable and must not keep the badge alive.
    const filter = { status: "pending", fromDate: { $gte: localDateKey() } };
    if (req.user.role === "manager") {
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    } else if (req.user.role === "hr") {
      // HR has an organisation-wide oversight queue; keep the requester's own
      // leave out of their badge count.
      if (req.user.employee) filter.employee = { $ne: req.user.employee };
    }
    res.json({ count: await Leave.countDocuments(filter) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/leave/:id/decide  { decision: "approve" | "reject", note }
//
// Two stages:
//   1. The requester's reporting manager acknowledges. Approving forwards the
//      request to HR/admin; rejecting ends the request.
//   2. HR or an administrator gives the final decision. Only this stage
//      deducts balance and marks attendance — a manager approval is never final.
export const decideLeave = async (req, res) => {
  try {
    const { decision, note } = req.body;
    if (!["approve", "reject"].includes(decision))
      return res.status(400).json({ message: "decision must be approve or reject" });

    const leave = await Leave.findById(req.params.id).populate("employee");
    if (!leave) return res.status(404).json({ message: "Leave request not found" });

    const employee = leave.employee;

    // Approvers (admin/HR/manager) raise their own requests too — but nobody
    // signs off on their own time off.
    if (String(employee?._id) === String(req.user.employee))
      return res.status(403).json({ message: "You cannot decide your own leave request" });

    const managerStage =
      req.user.role === "manager" &&
      (String(leave.managerApproval?.manager || "") === String(req.user._id) ||
        (employee?.reportingManager && String(employee.reportingManager) === String(req.user.employee)));
    const finalStage = req.user.role === "hr" || req.user.role === "admin";

    if (!managerStage && !finalStage)
      return res
        .status(403)
        .json({ message: "This request is waiting for the employee's manager, HR or an administrator" });

    if (leave.status !== "pending")
      return res.status(409).json({ message: `This request was already ${leave.status}` });

    if (deadlinePassed(leave))
      return res.status(409).json({ message: "The leave start date has passed — this request can no longer be decided" });

    // ---------- Stage 1: manager acknowledgement (not final) ----------
    if (managerStage) {
      if (leave.managerApproval?.status === "approved")
        return res.status(409).json({
          message: "You already approved this request — it is waiting for HR/admin final approval",
        });

      const now = new Date();
      leave.managerApproval = {
        manager: leave.managerApproval?.manager || req.user._id,
        decidedBy: req.user._id,
        decidedAt: now,
        note: note || "",
        status: decision === "approve" ? "approved" : "rejected",
      };

      if (decision === "reject") {
        // A manager's rejection ends the request; HR/admin no longer need it.
        leave.status = "rejected";
        leave.approver = req.user._id;
        leave.decidedAt = now;
        leave.decisionNote = note || "";
      }
      await leave.save();

      // Tell the employee what the manager decided.
      if (employee.user) {
        const empUser = await User.findById(employee.user);
        if (empUser) {
          if (decision === "approve") {
            await sendEmail("leaveManagerApproved", empUser.email, employee, leave);
            await notify(
              empUser._id,
              "Manager approved your leave",
              `Your ${leave.type} leave (${leave.days}d) was approved by ${req.user.name}. HR/admin final approval is pending.`,
              "leave",
              "/app/my-leaves"
            );
          } else {
            await sendEmail("leaveRejected", empUser.email, employee, leave);
            await notify(
              empUser._id,
              "Leave request rejected",
              `Your ${leave.type} leave (${leave.days}d) was rejected by ${req.user.name}${note ? ` — ${note}` : ""}`,
              "leave",
              "/app/my-leaves"
            );
          }
        }
      }

      // HR/admin see that the manager has acted, and get the final-approval job.
      const finals = await User.find({
        role: { $in: ["hr", "admin"] },
        isActive: true,
        _id: { $ne: req.user._id },
      }).select("_id email name");
      for (const final of finals) {
        if (String(final._id) === String(employee.user)) continue;
        await notify(
          final._id,
          decision === "approve" ? "Manager approved — final decision needed" : "Leave rejected by manager",
          `${employee.fullName}'s ${leave.type} leave (${leave.days}d) was ${
            decision === "approve" ? "approved by" : "rejected by"
          } ${req.user.name}`,
          "leave",
          "/app/leaves"
        );
        if (decision === "approve")
          await sendEmail("leaveFinalPending", final.email, employee, {
            ...leave.toObject(),
            managerName: req.user.name,
          });
      }

      await logAudit(
        req,
        decision === "approve" ? "leave.manager_approved" : "leave.manager_rejected",
        `${employee.fullName} (${leave.type}, ${leave.days}d)`,
        decision === "approve" ? "forwarded to HR/admin for final approval" : "request ended"
      );

      return res.json({
        message:
          decision === "approve"
            ? "Manager approval recorded — the request is now waiting for HR/admin final approval"
            : "Leave request rejected",
        leave,
      });
    }

    // ---------- Stage 2: final HR/admin decision ----------
    let remainingBalance;
    if (decision === "approve") {
      const balance = await getBalance(employee._id, leaveYear());
      if (leave.type === "unpaid") {
        balance.unpaid = (balance.unpaid || 0) + leave.days;
      } else {
        balance[leave.type] = Math.max(0, (balance[leave.type] || 0) - leave.days);
      }
      await balance.save();
      remainingBalance = balance[leave.type] ?? 0;
      leave.status = "approved";
    } else {
      leave.status = "rejected";
    }

    leave.approver = req.user._id;
    leave.decidedAt = new Date();
    leave.decisionNote = note || "";
    await leave.save();

    // Mark matching working days as "leave" in attendance
    if (leave.status === "approved") {
      const Attendance = (await import("../models/Attendance.js")).default;
      const { weekendDays } = await loadPolicy();
      for (const d of eachDate(leave.fromDate, leave.toDate)) {
        if (!isWorkingDay(d, weekendDays)) continue;
        await Attendance.updateOne(
          { employee: employee._id, date: d },
          { $set: { status: "leave" }, $setOnInsert: { employee: employee._id, date: d } },
          { upsert: true }
        );
      }
    }

    // Notify + email the employee
    if (employee.user) {
      const empUser = await User.findById(employee.user);
      if (empUser) {
        await sendEmail(
          leave.status === "approved" ? "leaveApproved" : "leaveRejected",
          empUser.email,
          employee,
          leave,
          { remainingBalance }
        );
        await notify(
          empUser._id,
          leave.status === "approved" ? "Leave approved 🎉" : "Leave request rejected",
          `Your ${leave.type} leave (${leave.days}d) was ${leave.status}${note ? ` — ${note}` : ""} (final decision by ${req.user.name})`,
          "leave",
          "/app/my-leaves"
        );
      }
    }

    // Close the loop with the manager who acknowledged the request.
    if (leave.managerApproval?.manager) {
      const manager = await User.findById(leave.managerApproval.manager);
      if (manager && String(manager._id) !== String(req.user._id)) {
        await notify(
          manager._id,
          `Leave ${leave.status}`,
          `${employee.fullName}'s ${leave.type} leave (${leave.days}d) was finally ${leave.status} by ${req.user.name}`,
          "leave",
          "/app/leaves"
        );
      }
    }

    await logAudit(
      req,
      `leave.${decision === "approve" ? "approved" : "rejected"}`,
      `${employee.fullName} (${leave.type}, ${leave.days}d)`,
      `final ${req.user.role} decision; manager stage: ${leave.managerApproval?.status || "not recorded"}`
    );
    res.json({ message: `Leave ${leave.status}`, leave });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/leave/:id/cancel — employee cancels own pending request
export const cancelLeave = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id).populate("employee");
    if (!leave) return res.status(404).json({ message: "Leave request not found" });
    if (String(leave.employee._id) !== String(req.user.employee))
      return res.status(403).json({ message: "You can only cancel your own requests" });
    if (leave.status !== "pending") return res.status(409).json({ message: "Only pending requests can be cancelled" });

    leave.status = "cancelled";
    await leave.save();
    await logAudit(req, "leave.cancelled", `${leave.employee.fullName} (${leave.type}, ${leave.days}d)`);
    res.json({ message: "Request cancelled", leave });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/leave/balances — own balances
export const myBalances = async (req, res) => {
  try {
    if (!req.user.employee) return res.json({ balances: {} });
    const balance = await getBalance(req.user.employee, leaveYear());
    res.json({
      balances: { annual: balance.annual, sick: balance.sick, casual: balance.casual, unpaid: balance.unpaid },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- helpers ----------
function countBusinessDays(from, to, weekendDays = [0, 6]) {
  let count = 0;
  const cur = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  while (cur <= end) {
    // Compare local day-of-week: toISOString() would shift the date back a day
    // for positive UTC offsets (e.g. PKT).
    if (!weekendDays.includes(cur.getDay())) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function eachDate(from, to) {
  const out = [];
  const cur = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  const ymd = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  while (cur <= end) {
    out.push(ymd(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}
