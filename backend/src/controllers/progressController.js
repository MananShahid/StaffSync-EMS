import ProgressReport from "../models/ProgressReport.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import Payroll from "../models/Payroll.js";
import Task from "../models/Task.js";
import { notify, logAudit } from "../utils/helpers.js";
import { monthKey } from "../utils/payroll.js";
import { loadPolicy, workingDayKeys, dateKeyOf } from "../utils/policy.js";
import { canAccessEmployee, managerScopeIds } from "../utils/access.js";

const approvers = (user) => ["admin", "hr", "manager"].includes(user.role);

// Aggregate one employee's real work data for the current month. Attendance is
// measured against the working days the employee was expected in, not against
// the handful of rows that happen to exist — three late clock-ins and no leave
// is 3 of ~20 working days, not 100% attendance.
const collectMetrics = async (employee) => {
  const month = monthKey();
  const policy = await loadPolicy();
  const now = new Date();
  const user = await User.findOne({ employee: employee._id }).select("_id");

  const [records, leaves, tasks, payroll] = await Promise.all([
    Attendance.find({ employee: employee._id, date: { $gte: `${month}-01` } }),
    Leave.find({ employee: employee._id, status: "approved", toDate: { $gte: `${month}-01` } }),
    Task.find({ assignedTo: user?._id }),
    Payroll.findOne({ employee: employee._id, period: month }),
  ]);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const joined = employee.joiningDate ? new Date(employee.joiningDate) : null;
  const expectedDays = workingDayKeys(
    joined && joined > monthStart ? joined : monthStart,
    now,
    policy.weekendDays
  );

  const attended = new Set(
    records
      .filter((r) => ["present", "late", "workFromHome"].includes(r.status))
      .map((r) => r.date)
  );
  const leaveOn = (key) =>
    leaves.some((l) => key >= l.fromDate && key <= l.toDate) ||
    records.some((r) => r.date === key && r.status === "leave");
  // A company holiday recorded in attendance is not an absence either.
  const holidayOn = (key) =>
    records.some((r) => r.date === key && r.status === "holiday");
  const todayKey = dateKeyOf(now);

  // Today only counts once it is recorded, so a report generated in the
  // morning does not call the current day an absence.
  const requiredDays = expectedDays.filter(
    (key) => key !== todayKey || attended.has(key) || leaveOn(key) || holidayOn(key)
  );
  const countableDays = requiredDays.filter((key) => !holidayOn(key));

  const presentDays = records.filter((r) => r.status === "present").length;
  const lateDays = records.filter((r) => r.status === "late").length;
  const leaveDays = countableDays.filter((key) => leaveOn(key)).length;
  const absentDays = countableDays.filter((key) => !attended.has(key) && !leaveOn(key)).length;
  // Approved leave is not an absence, so it is excluded from the rate.
  const accountableDays = countableDays.length - leaveDays;
  const attendanceRate = accountableDays
    ? Math.round(((accountableDays - absentDays) / accountableDays) * 100)
    : null;
  const overtimeHours = +(records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0) / 60).toFixed(1);

  const tasksCompleted = tasks.filter((t) => t.status === "completed").length;
  const tasksOpen = tasks.filter((t) => t.status !== "completed").length;

  return {
    presentDays,
    lateDays,
    leaveDays,
    absentDays,
    workingDays: countableDays.length,
    attendanceRate,
    overtimeHours,
    tasksCompleted,
    tasksOpen,
    netSalary: payroll?.netSalary || 0,
  };
};

// Deterministic narrative — works with zero API keys configured.
const buildNarrative = (employee, metrics) => {
  const {
    presentDays,
    lateDays,
    leaveDays,
    absentDays,
    workingDays,
    attendanceRate,
    overtimeHours,
    tasksCompleted,
    tasksOpen,
  } = metrics;
  const workedDays = presentDays + lateDays;
  const accountableDays = workingDays - leaveDays;

  const highlights = [];
  const concerns = [];

  if (presentDays > 0) highlights.push(`${presentDays} days present so far this month`);
  if (overtimeHours > 0) highlights.push(`${overtimeHours}h overtime recorded`);
  if (tasksCompleted > 0) highlights.push(`${tasksCompleted} work assignment(s) completed`);
  if (attendanceRate !== null && attendanceRate >= 95) highlights.push(`${attendanceRate}% attendance rate`);

  if (lateDays > 2) concerns.push(`${lateDays} late arrivals — punctuality slipping`);
  if (absentDays > 0) concerns.push(`${absentDays} working day(s) with no attendance recorded`);
  if (tasksOpen > tasksCompleted && tasksOpen > 3)
    concerns.push(`${tasksOpen} open assignment(s) vs ${tasksCompleted} completed — backlog building`);

  const parts = [];
  parts.push(
    attendanceRate === null
      ? `No attendance has been recorded for ${employee.fullName} yet this month.`
      : `${employee.fullName} (${employee.employeeCode}) attended ${workedDays} of ${accountableDays} working day(s) this month (${attendanceRate}% attendance).`
  );
  if (lateDays) parts.push(`${lateDays} late arrival(s).`);
  if (leaveDays) parts.push(`${leaveDays} approved leave day(s) taken.`);
  if (absentDays) parts.push(`${absentDays} working day(s) without attendance.`);
  parts.push(
    tasksCompleted + tasksOpen > 0
      ? `Work assignments: ${tasksCompleted} completed, ${tasksOpen} still open.`
      : "No work assignments have been issued to this employee yet."
  );
  if (metrics.netSalary) parts.push(`Net pay for this period is ${metrics.netSalary.toLocaleString()} PKR.`);
  parts.push(
    highlights.length
      ? "Wins this period: " + highlights.join("; ") + "."
      : "Nothing stands out positively yet this period."
  );
  if (concerns.length) parts.push("Needs attention: " + concerns.join("; ") + ".");

  return { summary: parts.join(" "), highlights, concerns };
};

const askGemini = async (employee, metrics, fallback) => {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    const prompt = `You are an HR analyst. In 3 short sentences, summarise this employee's month and give ONE concrete recommendation.
Employee: ${employee.fullName}, ${employee.designation}, ${employee.department}.
Metrics: ${JSON.stringify(metrics)}.
Rules-based draft: ${fallback}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-2.0-flash"}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const payload = { contents: [{ role: "user", parts: [{ text: prompt }] }] };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch (e) {
    console.error("[PROGRESS] Gemini failed, using rules:", e.message);
    return null;
  }
};

// Resolve which employee a request targets, and whether the caller may see them.
const resolveTarget = async (req) => {
  const employeeId =
    req.params.employeeId || (req.user.employee ? String(req.user.employee) : null);

  if (!employeeId) return { error: "No employee record is linked to your account" };

  const employee = await Employee.findById(employeeId);
  if (!employee) return { error: "Employee not found" };

  const isSelf = String(employee._id) === String(req.user.employee);
  if (!isSelf && !approvers(req.user)) return { error: "Not allowed" };

  return { employee };
};

// POST /api/progress/generate { employeeId? }  — generate a report for self (or a reportable employee)
export const generateReport = async (req, res) => {
  try {
    const { employee, error } = await resolveTarget(req);
    if (error) return res.status(error === "Employee not found" ? 404 : 403).json({ message: error });

    const metrics = await collectMetrics(employee);
    const { summary: ruleSummary, highlights, concerns } = buildNarrative(employee, metrics);

    const aiSummary = await askGemini(employee, metrics, ruleSummary);
    const report = await ProgressReport.create({
      employee: employee._id,
      period: monthKey(),
      summary: aiSummary || ruleSummary,
      metrics,
      highlights,
      concerns,
      source: aiSummary ? "gemini" : "local-rules",
      generatedBy: req.user._id,
    });

    await logAudit(req, "progress.generated", `${employee.fullName} (${monthKey()})`);
    res.status(201).json({ report });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/progress/mine — my own reports
export const myReports = async (req, res) => {
  try {
    if (!req.user.employee) return res.json({ reports: [] });
    const reports = await ProgressReport.find({ employee: req.user.employee })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/progress/team — reports across the team (approvers only)
export const teamList = async (req, res) => {
  try {
    if (!approvers(req.user)) return res.status(403).json({ message: "You do not have permission" });

    let employees = [];
    if (req.user.role === "manager" && req.user.employee) {
      employees = await Employee.find({ _id: { $in: await managerScopeIds(req.user.employee) } });
    } else {
      employees = await Employee.find({ status: { $ne: "resigned" } });
    }

    const reports = await ProgressReport.find({ employee: { $in: employees.map((e) => e._id) } })
      .populate("employee", "fullName employeeCode department designation")
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ reports });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/progress/employee/:employeeId
export const employeeReports = async (req, res) => {
  try {
    if (!approvers(req.user)) return res.status(403).json({ message: "You do not have permission" });
    if (!(await canAccessEmployee(req.user, req.params.employeeId)))
      return res.status(403).json({ message: "That employee is outside your team" });
    const reports = await ProgressReport.find({ employee: req.params.employeeId })
      .populate("employee", "fullName employeeCode department designation")
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/progress/:id/share { userId } — share a report with someone
export const shareReport = async (req, res) => {
  try {
    if (!approvers(req.user)) return res.status(403).json({ message: "You do not have permission" });

    const report = await ProgressReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: "Report not found" });
    if (!(await canAccessEmployee(req.user, report.employee)))
      return res.status(403).json({ message: "That report belongs to another team" });

    const { userId } = req.body;
    if (userId) {
      const target = await User.findById(userId);
      if (!target) return res.status(404).json({ message: "User not found" });
      report.sharedTo.addToSet(target._id);
      await report.save();
      const employee = await Employee.findById(report.employee).select("fullName");
      await notify(
        target._id,
        "Progress report shared 📊",
        `${req.user.name} shared ${employee?.fullName || "an employee"}'s progress report with you`,
        "progress",
        "/app/progress"
      );
    }

    res.json({ message: "Report shared", report });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};