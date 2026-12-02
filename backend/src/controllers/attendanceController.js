import Attendance from "../models/Attendance.js";
import AttendanceRequest from "../models/AttendanceRequest.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import WorkingHours from "../models/WorkingHours.js";
import { dateKey } from "../utils/payroll.js";
import { logAudit, notify } from "../utils/helpers.js";
import { managerScopeIds, resolveApproval, approverUsersFor } from "../utils/access.js";

// Default policy values (used if the working-hours doc is missing for any reason).
const DEFAULT_OFFICE_START_TIME = "09:00";
const DEFAULT_LATE_THRESHOLD_MINUTES = 15;
const DEFAULT_STANDARD_HOURS_MINUTES = 480;

// Synchronous cache used by the synchronous recompute() helper.
let _policy = {
  officeStartTime: DEFAULT_OFFICE_START_TIME,
  lateThresholdMinutes: DEFAULT_LATE_THRESHOLD_MINUTES,
  standardHoursMinutes: DEFAULT_STANDARD_HOURS_MINUTES,
};

/** Async helper — refetches the policy from MongoDB and updates the sync cache.
 *  Call this at the top of every request handler so the live values flow into
 *  clock-in/out and admin corrections.
 */
const refreshPolicy = async () => {
  try {
    const p = await WorkingHours.findOne().lean();
    if (p) {
      _policy.officeStartTime = p.officeStartTime ?? DEFAULT_OFFICE_START_TIME;
      _policy.lateThresholdMinutes = p.lateThresholdMinutes ?? DEFAULT_LATE_THRESHOLD_MINUTES;
      _policy.standardHoursMinutes = p.standardHoursMinutes ?? DEFAULT_STANDARD_HOURS_MINUTES;
    }
  } catch {
    // If MongoDB is unreachable, keep using the last-known / default values.
  }
};

const parseClockMinutes = (value, fallback) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : fallback;
};

// Lateness is measured from the office start plus the configured grace period,
// not from midnight.
const lateMinutes = (when, policy) => {
  const cutoff = parseClockMinutes(policy.officeStartTime, 9 * 60) + (policy.lateThresholdMinutes ?? 0);
  return Math.max(0, when.getHours() * 60 + when.getMinutes() - cutoff);
};

// Single source of truth for the derived fields, so self clock-in/out and
// admin corrections always agree.
const recompute = (record) => {
  if (!record.clockIn) {
    record.minutesLate = 0;
    record.minutesWorked = 0;
    record.overtimeMinutes = 0;
    return record;
  }

  record.minutesLate = lateMinutes(record.clockIn, _policy);

  if (record.clockOut) {
    const worked = Math.max(0, Math.floor((record.clockOut - record.clockIn) / 60000));
    record.minutesWorked = worked;
    record.overtimeMinutes = Math.max(0, worked - _policy.standardHoursMinutes);
  } else {
    record.minutesWorked = 0;
    record.overtimeMinutes = 0;
  }

  if (["present", "late"].includes(record.status)) {
    record.status = record.minutesLate > 0 ? "late" : "present";
  }
  return record;
};

// POST /api/attendance/clock-in
export const clockIn = async (req, res) => {
  try {
    // Admins govern attendance rather than being tracked by it, so they never
    // clock in themselves (their records are managed via manual correction).
    if (req.user.role === "admin")
      return res.status(403).json({ message: "Administrators do not clock in — attendance is managed from records" });

    const employeeId = req.user.employee;
    if (!employeeId) return res.status(400).json({ message: "No employee profile linked to this account" });

    const today = dateKey();
    const now = new Date();
    const existing = await Attendance.findOne({ employee: employeeId, date: today });
    if (existing?.clockIn) return res.status(409).json({ message: "You have already clocked in today" });

    await refreshPolicy();
    const minsLate = lateMinutes(now, _policy);
    const status = minsLate > 0 ? "late" : "present";

    let attendance;
    if (existing) {
      existing.clockIn = now;
      existing.status = status;
      existing.minutesLate = minsLate;
      attendance = await existing.save();
    } else {
      attendance = await Attendance.create({ employee: employeeId, date: today, clockIn: now, status, minutesLate: minsLate });
    }

    const late = status === "late";
    res.json({
      message: late
        ? `Clocked in — you are late by ${minsLate} minute${minsLate === 1 ? "" : "s"}.`
        : "Clocked in. Have a productive day!",
      late,
      minutesLate: minsLate,
      attendance,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/attendance/clock-out
export const clockOut = async (req, res) => {
  try {
    if (req.user.role === "admin")
      return res.status(403).json({ message: "Administrators do not clock out" });

    const employeeId = req.user.employee;
    const today = dateKey();
    const attendance = await Attendance.findOne({ employee: employeeId, date: today });

    if (!attendance?.clockIn) return res.status(400).json({ message: "You need to clock in first" });
    if (attendance.clockOut) return res.status(409).json({ message: "You have already clocked out today" });

    await refreshPolicy();
    attendance.clockOut = new Date();
    recompute(attendance);
    await attendance.save();

    const minutes = attendance.minutesWorked;
    const h = Math.floor(minutes / 60), m = minutes % 60;
    res.json({ message: `Clocked out — ${h}h ${m}m logged today`, attendance });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/attendance/:id/times  { clockIn: "HH:MM", clockOut: "HH:MM" | "" }  (admin/hr)
// Lets an admin correct a wrong or missing clock-in/clock-out; every derived
// field (worked, late, overtime, status) is recalculated from the new times.
export const updateTimes = async (req, res) => {
  try {
    const record = await Attendance.findById(req.params.id);
    if (!record) return res.status(404).json({ message: "Attendance record not found" });

    // Build a local Date on the record's own day from "HH:MM"
    const at = (hhmm) => {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || "").trim());
      if (!m) return null;
      const d = new Date(`${record.date}T00:00:00`);
      d.setHours(Number(m[1]), Number(m[2]), 0, 0);
      return d;
    };

    const rawIn = String(req.body?.clockIn ?? "").trim();
    const rawOut = String(req.body?.clockOut ?? "").trim();

    if (!rawIn) return res.status(400).json({ message: "Clock-in time is required" });
    const clockIn = at(rawIn);
    if (!clockIn) return res.status(400).json({ message: "Clock-in must be a valid time (HH:MM)" });

    const clockOut = rawOut ? at(rawOut) : null;
    if (rawOut && !clockOut) return res.status(400).json({ message: "Clock-out must be a valid time (HH:MM)" });
    if (clockOut && clockOut <= clockIn) return res.status(400).json({ message: "Clock-out must be after clock-in" });

    // Manual corrections must be explainable — the reason lands in the audit log.
    const reason = String(req.body?.note ?? "").trim();
    if (!reason) return res.status(400).json({ message: "A reason is required for a manual correction" });

    await refreshPolicy();
    record.clockIn = clockIn;
    record.clockOut = clockOut;
    record.note = reason;
    recompute(record);
    await record.save();

    await logAudit(
      req,
      "attendance.timesUpdated",
      `${record.date}: ${rawIn} → ${rawOut || "still open"}`,
      reason
    );

    res.json({ message: "Attendance times updated", record });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/me?month=YYYY-MM
export const myAttendance = async (req, res) => {
  try {
    const month = req.query.month || dateKey().slice(0, 7);
    const from = `${month}-01`;
    const to = `${month}-31`;
    const records = await Attendance.find({
      employee: req.user.employee,
      date: { $gte: from, $lte: to },
    }).sort({ date: 1 });
    res.json({ records, month });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/today
export const todayStatus = async (req, res) => {
  try {
    const today = dateKey();
    const record = await Attendance.findOne({ employee: req.user.employee, date: today });
    res.json({ record, date: today });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance  (admin/hr/manager) ?date=YYYY-MM-DD
export const allAttendance = async (req, res) => {
  try {
    const date = req.query.date || dateKey();
    const filter = { date };
    // Managers are limited to their own department + direct reports.
    if (req.user.role === "manager") {
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    }
    const records = await Attendance.find(filter)
      .populate("employee", "fullName employeeCode department designation profilePhoto")
      .sort({ "employee.fullName": 1 });
    res.json({ records, date });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/summary?month=YYYY-MM  (admin/hr)
export const attendanceSummary = async (req, res) => {
  try {
    const month = req.query.month || dateKey().slice(0, 7);
    const employeeFilter = { status: { $ne: "resigned" } };
    if (req.user.role === "manager") {
      employeeFilter._id = { $in: await managerScopeIds(req.user.employee) };
    }
    const employees = await Employee.find(employeeFilter);
    const records = await Attendance.find({ date: { $gte: `${month}-01`, $lte: `${month}-31` } });

    const summary = employees.map((e) => {
      const recs = records.filter((r) => String(r.employee) === String(e._id));
      const present = recs.filter((r) => r.status === "present").length;
      const late = recs.filter((r) => r.status === "late").length;
      const leave = recs.filter((r) => r.status === "leave").length;
      const absent = recs.filter((r) => r.status === "absent").length;
      const otMinutes = recs.reduce((s, r) => s + (r.overtimeMinutes || 0), 0);
      return {
        employee: { _id: e._id, fullName: e.fullName, employeeCode: e.employeeCode, department: e.department },
        present, late, leave, absent, overtimeHours: +(otMinutes / 60).toFixed(1),
      };
    });
    res.json({ summary, month });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Attendance correction requests ----------

// Build a local Date on the record's own day from "HH:MM".
const atTimeOn = (date, hhmm) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || "").trim());
  if (!m) return null;
  const d = new Date(`${date}T00:00:00`);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
};

// POST /api/attendance/requests — employee asks for a correction
// The original times are stored with the request; the attendance row is only
// touched once the routed approver approves it.
export const requestCorrection = async (req, res) => {
  try {
    const date = String(req.body?.date || "").trim();
    const reason = String(req.body?.reason || "").trim();
    const rawIn = String(req.body?.clockIn ?? "").trim();
    const rawOut = String(req.body?.clockOut ?? "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      return res.status(400).json({ message: "A valid date is required" });
    if (!reason) return res.status(400).json({ message: "A reason is required" });

    const employee = req.user.employee ? await Employee.findById(req.user.employee) : null;
    if (!employee) return res.status(400).json({ message: "No employee profile linked" });

    const record = await Attendance.findOne({ employee: employee._id, date });
    if (!record) return res.status(404).json({ message: "No attendance record exists for that date" });

    const clockIn = atTimeOn(date, rawIn);
    if (!clockIn) return res.status(400).json({ message: "Clock-in must be a valid time (HH:MM)" });
    const clockOut = rawOut ? atTimeOn(date, rawOut) : null;
    if (rawOut && !clockOut) return res.status(400).json({ message: "Clock-out must be a valid time (HH:MM)" });
    if (clockOut && clockOut <= clockIn)
      return res.status(400).json({ message: "Clock-out must be after clock-in" });

    const pending = await AttendanceRequest.findOne({ employee: employee._id, date, status: "pending" });
    if (pending)
      return res.status(409).json({ message: "You already have a pending correction for this date" });

    const { route, approverUser } = await resolveApproval(employee, req.user.role, req.user._id);
    const request = await AttendanceRequest.create({
      employee: employee._id,
      date,
      clockIn,
      clockOut,
      original: { clockIn: record.clockIn, clockOut: record.clockOut },
      reason,
      route,
      approverUser,
    });

    const approvers = approverUser
      ? await User.find({ _id: approverUser, isActive: true })
      : await approverUsersFor(route);
    for (const approver of approvers) {
      if (String(approver._id) === String(req.user._id)) continue;
      await notify(
        approver._id,
        "Attendance correction requested",
        `${employee.fullName} requested a correction for ${date}`,
        "system",
        "/app/attendance"
      );
    }

    await logAudit(req, "attendance.correctionRequested", `${employee.fullName} — ${date}`, reason);
    res.status(201).json({ message: "Correction request submitted for approval", request });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/requests/me — own correction requests
export const myCorrections = async (req, res) => {
  try {
    const requests = await AttendanceRequest.find({ employee: req.user.employee })
      .sort({ createdAt: -1 })
      .populate("decidedBy", "name");
    res.json({ requests });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/attendance/requests (admin/hr/manager) — the routed queue
export const listCorrections = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    if (req.user.role === "manager") {
      filter.route = "manager";
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    } else if (req.user.role === "hr") {
      filter.route = "hr";
    }

    const requests = await AttendanceRequest.find(filter)
      .populate("employee", "fullName employeeCode department designation")
      .populate("decidedBy", "name")
      .sort({ createdAt: -1 });
    res.json({ requests, me: req.user.employee || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/attendance/requests/:id/decide { decision, note }
export const decideCorrection = async (req, res) => {
  try {
    const { decision, note } = req.body;
    if (!["approve", "reject"].includes(decision))
      return res.status(400).json({ message: "decision must be approve or reject" });

    const request = await AttendanceRequest.findById(req.params.id).populate("employee");
    if (!request) return res.status(404).json({ message: "Correction request not found" });
    if (String(request.employee?._id) === String(req.user.employee))
      return res.status(403).json({ message: "You cannot decide your own correction request" });
    if (request.status !== "pending")
      return res.status(409).json({ message: `This request was already ${request.status}` });

    const isRoutedManager =
      request.route === "manager" &&
      req.user.role === "manager" &&
      (String(request.approverUser || "") === String(req.user._id) ||
        String(request.employee?.reportingManager || "") === String(req.user.employee));
    const isRoutedHr = request.route === "hr" && req.user.role === "hr";
    const isRoutedAdmin = request.route === "admin" && req.user.role === "admin";
    const override = req.user.role === "admin" && request.route !== "admin";

    if (!isRoutedManager && !isRoutedHr && !isRoutedAdmin && req.user.role !== "admin")
      return res.status(403).json({ message: "This request is routed to a different approver" });

    request.status = decision === "approve" ? "approved" : "rejected";
    request.decidedBy = req.user._id;
    request.decidedAt = new Date();
    request.decisionNote = note || "";

    if (decision === "approve") {
      const record = await Attendance.findOne({ employee: request.employee._id, date: request.date });
      if (!record) return res.status(409).json({ message: "The attendance record no longer exists" });

      await refreshPolicy();
      record.clockIn = request.clockIn;
      record.clockOut = request.clockOut;
      record.note = `Correction approved: ${request.reason}`;
      recompute(record);
      await record.save();
    }

    await request.save();

    if (request.employee?.user) {
      const empUser = await User.findById(request.employee.user);
      if (empUser) {
        await notify(
          empUser._id,
          request.status === "approved" ? "Attendance correction approved" : "Attendance correction rejected",
          `Your correction for ${request.date} was ${request.status}${note ? ` — ${note}` : ""}`,
          "system",
          "/app/my-attendance"
        );
      }
    }

    await logAudit(
      req,
      `attendance.correction${request.status === "approved" ? "Approved" : "Rejected"}`,
      `${request.employee?.fullName} — ${request.date}`,
      override ? "admin override of a request routed elsewhere" : request.reason
    );
    res.json({ message: `Correction ${request.status}`, request });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/attendance/requests/:id/cancel — own pending request
export const cancelCorrection = async (req, res) => {
  try {
    const request = await AttendanceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: "Correction request not found" });
    if (String(request.employee) !== String(req.user.employee))
      return res.status(403).json({ message: "You can only cancel your own request" });
    if (request.status !== "pending")
      return res.status(409).json({ message: "Only pending requests can be cancelled" });

    request.status = "cancelled";
    await request.save();
    await logAudit(req, "attendance.correctionCancelled", request.date, request.reason);
    res.json({ message: "Correction request cancelled", request });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
