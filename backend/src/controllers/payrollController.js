import Payroll from "../models/Payroll.js";
import PayrollAdjustment from "../models/PayrollAdjustment.js";
import Employee from "../models/Employee.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import fs from "fs";
import path from "path";
import { computePayroll, monthKey, dateKey, totalsWithAdjustments } from "../utils/payroll.js";
import { loadPolicy, workingDayKeys, periodEndKey } from "../utils/policy.js";
import { generatePayslipPDF } from "../utils/payslip.js";
import { payslipsDir, uploadsDir, removePayslipFile } from "../utils/files.js";
import { sendEmail, notify, logAudit } from "../utils/helpers.js";

// The stored path is never exposed: every response points at the authenticated
// download route so a salary PDF cannot be fetched by guessing a file name.
const withDownloadUrl = (payroll) => ({
  ...(payroll.toObject ? payroll.toObject() : payroll),
  pdfUrl: `/api/payroll/${payroll._id}/payslip`,
});

// Attendance and pay for one employee in one period. Working days (from the
// policy's weekend configuration) are the denominator, so approved leave is
// never mistaken for absence and unrecorded days are.
const computeEmployeePay = async (employee, period, policy) => {
  const periodStart = `${period}-01`;
  const periodEnd = periodEndKey(period);
  const todayKey = dateKey(new Date());
  const rangeEnd = periodEnd < todayKey ? periodEnd : todayKey;

  const [records, leaves] = await Promise.all([
    Attendance.find({ employee: employee._id, date: { $gte: periodStart, $lte: periodEnd } }),
    Leave.find({
      employee: employee._id,
      status: "approved",
      fromDate: { $lte: periodEnd },
      toDate: { $gte: periodStart },
    }),
  ]);

  const requiredDays =
    rangeEnd >= periodStart
      ? workingDayKeys(
          new Date(`${periodStart}T00:00:00`),
          new Date(`${rangeEnd}T00:00:00`),
          policy.weekendDays
        )
      : [];

  const attended = new Set(
    records
      .filter((r) => ["present", "late", "workFromHome"].includes(r.status))
      .map((r) => r.date)
  );
  // A day covered by approved leave, an attendance "leave" row, or a company
  // holiday is not an absence.
  const leaveType = new Map(
    records.filter((r) => r.status === "leave").map((r) => [r.date, "paid"])
  );
  for (const leave of leaves) {
    for (const key of requiredDays) {
      if (key >= leave.fromDate && key <= leave.toDate)
        leaveType.set(key, leave.type === "unpaid" ? "unpaid" : "paid");
    }
  }
  for (const record of records) {
    if (record.status === "holiday" && !leaveType.has(record.date)) leaveType.set(record.date, "holiday");
  }

  // Today only counts once it is recorded, so a mid-day run does not mark the
  // current day absent.
  const counted = requiredDays.filter(
    (key) => key !== todayKey || attended.has(key) || leaveType.has(key)
  );

  const presentDays = counted.filter((key) => attended.has(key)).length;
  const leaveDaysPaid = counted.filter((key) => leaveType.get(key) === "paid").length;
  const unpaidLeaveDays = counted.filter((key) => leaveType.get(key) === "unpaid").length;
  const absentDays = counted.filter((key) => !attended.has(key) && !leaveType.has(key)).length;
  const lateCount = records.filter((r) => r.status === "late").length;
  const overtimeHours = +(records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0) / 60).toFixed(1);

  const calc = computePayroll({
    baseSalary: employee.baseSalary,
    overtimeHours,
    unpaidLeaveDays,
    lateCount,
    absentDays,
    latePenaltyAmount: policy.latePenaltyAmount,
    absenceDeductionPercent: policy.absenceDeductionPercent,
  });

  return { calc, presentDays, absentDays, leaveDaysPaid, unpaidLeaveDays, overtimeHours, lateCount };
};

// POST /api/payroll/generate { period: "YYYY-MM" }  (admin/hr)
export const generatePayroll = async (req, res) => {
  try {
    const period = req.body.period || monthKey();
    if (!/^\d{4}-\d{2}$/.test(period)) return res.status(400).json({ message: "period must be YYYY-MM" });

    const existing = await Payroll.countDocuments({ period });
    if (existing > 0) return res.status(409).json({ message: `Payroll for ${period} already exists (${existing} slips). Delete them first to regenerate.` });

    const employees = await Employee.find({ status: { $ne: "resigned" } }).populate("user", "email");
    if (!employees.length) return res.status(400).json({ message: "No active employees found" });

    const policy = await loadPolicy();
    const drafts = await PayrollAdjustment.find({ period }).lean();
    const draftByEmployee = new Map(drafts.map((d) => [String(d.employee), d.adjustments || []]));
    const results = [];

    // Price every slip before writing anything: one over-deducted employee must
    // block the run instead of leaving a half-generated period behind.
    const prepared = [];
    for (const employee of employees) {
      const data = await computeEmployeePay(employee, period, policy);
      const adjustments = draftByEmployee.get(String(employee._id)) || [];
      const totals = totalsWithAdjustments({
        baseSalary: employee.baseSalary,
        components: data.calc.components,
        adjustments,
      });
      if (totals.netSalary < 0)
        return res.status(400).json({
          message: `Manual deductions exceed the gross salary for ${employee.fullName}. Reduce them and generate again.`,
        });
      prepared.push({ employee, data, adjustments, totals });
    }

    for (const { employee, data, adjustments, totals } of prepared) {
      const { presentDays, absentDays, leaveDaysPaid, unpaidLeaveDays, overtimeHours, lateCount } = data;

      const payroll = await Payroll.create({
        employee: employee._id,
        period,
        baseSalary: employee.baseSalary,
        components: data.calc.components,
        adjustments,
        grossSalary: totals.grossSalary,
        totalDeductions: totals.totalDeductions,
        netSalary: totals.netSalary,
        presentDays,
        absentDays,
        leaveDaysPaid,
        unpaidLeaveDays,
        overtimeHours,
        lateCount,
        generatedBy: req.user._id,
      });

      // Generate PDF
      const { fileName } = await generatePayslipPDF({ employee, payroll });
      payroll.pdfFile = fileName;
      payroll.pdfUrl = `/api/payroll/${payroll._id}/payslip`;
      await payroll.save();

      // Email + notification
      if (employee.user?.email) {
        await sendEmail("payrollGenerated", employee.user.email, employee, payroll);
      }
      if (employee.user) {
        await notify(employee.user?._id || employee.user, "Pay slip ready 💰", `Your pay slip for ${period} has been generated`, "payroll", "/app/my-payslips");
      }

      results.push({ employee: employee.fullName, code: employee.employeeCode, net: totals.netSalary });
    }

    await logAudit(req, "payroll.generated", `Period ${period}`, `${results.length} pay slips`);
    res.json({ message: `Payroll generated for ${results.length} employees (${period})`, results });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Validate the manual lines HR/admin type for one employee. Kept in one place
// so the draft they save and the slip payroll builds read the same rules.
const parseAdjustments = (raw) => {
  if (raw == null) return { adjustments: [] };
  if (!Array.isArray(raw)) return { error: "adjustments must be an array" };
  if (raw.length > 20) return { error: "At most 20 adjustment lines per employee" };

  const adjustments = [];
  for (const item of raw) {
    const label = String(item?.label || "").trim();
    const amount = Math.round(Number(item?.amount));
    const type = item?.type === "earning" ? "earning" : "deduction";
    if (!label) return { error: "Every adjustment needs a label" };
    if (label.length > 80) return { error: "Adjustment labels must be 80 characters or fewer" };
    if (!Number.isFinite(amount) || amount <= 0)
      return { error: `Amount for "${label}" must be greater than zero` };
    adjustments.push({ label, amount, type });
  }
  return { adjustments };
};

// PUT /api/payroll/adjustments  { period, employeeId, adjustments: [...] } (admin/hr)
// Saves the deduction/earning lines for ONE employee on an UNGENERATED period.
// Payroll applies them when HR/admin run generation, so corrections are decided
// with the attendance figures in front of them rather than on an issued slip.
export const saveAdjustments = async (req, res) => {
  try {
    const period = req.body.period || monthKey();
    if (!/^\d{4}-\d{2}$/.test(period)) return res.status(400).json({ message: "period must be YYYY-MM" });

    const employee = await Employee.findById(req.body.employeeId).select("fullName employeeCode status");
    if (!employee) return res.status(404).json({ message: "Employee not found" });
    if (employee.status === "resigned")
      return res.status(400).json({ message: "Resigned employees are not included in payroll" });

    const generated = await Payroll.countDocuments({ period });
    if (generated > 0)
      return res.status(409).json({
        message: `Payroll for ${period} is already generated. Delete this period's slips to change adjustments.`,
      });

    const { adjustments, error } = parseAdjustments(req.body.adjustments);
    if (error) return res.status(400).json({ message: error });

    const key = { employee: employee._id, period };
    if (!adjustments.length) {
      await PayrollAdjustment.deleteOne(key);
    } else {
      await PayrollAdjustment.findOneAndUpdate(
        key,
        {
          adjustments: adjustments.map((a) => ({ ...a, addedBy: req.user._id, addedAt: new Date() })),
          updatedBy: req.user._id,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    await logAudit(
      req,
      "payroll.adjustment_saved",
      `${employee.fullName} — ${period}`,
      adjustments.length ? `${adjustments.length} manual line(s)` : "manual lines cleared"
    );

    res.json({
      message: adjustments.length
        ? `Saved ${adjustments.length} adjustment line(s) for ${employee.fullName} (${period})`
        : `Cleared adjustments for ${employee.fullName} (${period})`,
      adjustments,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/payroll  (admin/hr) — all slips for a period
export const listPayroll = async (req, res) => {
  try {
    const period = req.query.period || monthKey();
    const payrolls = await Payroll.find({ period })
      .populate("employee", "fullName employeeCode department designation")
      .sort({ "employee.fullName": 1 });
    res.json({ payrolls: payrolls.map(withDownloadUrl), period });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/payroll/periods  (admin/hr) — months that have pay slips, newest first
// The Payroll page opens on the newest month that actually has slips instead of
// guessing the current month.
export const listPeriods = async (req, res) => {
  try {
    const periods = await Payroll.distinct("period");
    periods.sort((a, b) => String(b).localeCompare(String(a)));
    res.json({ periods });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/payroll/me — own slips
export const myPayrolls = async (req, res) => {
  try {
    const payrolls = await Payroll.find({ employee: req.user.employee }).sort({ period: -1 });
    res.json({ payrolls: payrolls.map(withDownloadUrl) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/payroll/:id/payslip — the owner, or HR/admin, downloads the PDF.
export const downloadPayslip = async (req, res) => {
  try {
    const payroll = await Payroll.findById(req.params.id).populate("employee", "employeeCode fullName");
    if (!payroll) return res.status(404).json({ message: "Pay slip not found" });

    const employeeId = payroll.employee?._id || payroll.employee;
    const isOwner = req.user.employee && String(req.user.employee) === String(employeeId);
    const isPayrollAdmin = ["admin", "hr"].includes(req.user.role);
    if (!isOwner && !isPayrollAdmin)
      return res.status(403).json({ message: "You do not have access to this pay slip" });

    // Older slips may only know their generated name through the employee code.
    const fileName =
      payroll.pdfFile || `payslip-${payroll.period}-${payroll.employee?.employeeCode}.pdf`;
    const safeName = path.basename(fileName);
    const file = [path.join(payslipsDir, safeName), path.join(uploadsDir, safeName)].find((candidate) =>
      fs.existsSync(candidate)
    );
    if (!file)
      return res.status(404).json({ message: "Pay slip PDF is missing. Ask HR to regenerate payroll." });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName.replace(/"/g, "")}"`);
    res.setHeader("Cache-Control", "private, no-store");
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/payroll/period/:period  (admin) — regenerate support
export const deletePeriod = async (req, res) => {
  try {
    const slips = await Payroll.find({ period: req.params.period }).select("pdfFile pdfUrl");
    const result = await Payroll.deleteMany({ period: req.params.period });
    for (const slip of slips) removePayslipFile(slip);
    await logAudit(req, "payroll.deleted", `Period ${req.params.period}`, `${result.deletedCount} slips`);
    res.json({ message: `Deleted ${result.deletedCount} pay slips for ${req.params.period}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/payroll/preview?period=YYYY-MM — the pre-generation worksheet (admin/hr)
// Shows every active employee's attendance-driven pay plus the manual lines
// already saved for them, so the whole period can be reviewed before issuing.
export const previewPayroll = async (req, res) => {
  try {
    const period = req.query.period || monthKey();
    if (!/^\d{4}-\d{2}$/.test(period)) return res.status(400).json({ message: "period must be YYYY-MM" });

    const employees = await Employee.find({ status: { $ne: "resigned" } }).sort({ employeeCode: 1 });
    const policy = await loadPolicy();
    const drafts = await PayrollAdjustment.find({ period }).lean();
    const draftByEmployee = new Map(drafts.map((d) => [String(d.employee), d.adjustments || []]));
    const generated = await Payroll.countDocuments({ period });

    const preview = [];
    for (const employee of employees) {
      const data = await computeEmployeePay(employee, period, policy);
      const adjustments = draftByEmployee.get(String(employee._id)) || [];
      const totals = totalsWithAdjustments({
        baseSalary: employee.baseSalary,
        components: data.calc.components,
        adjustments,
      });
      preview.push({
        employeeId: employee._id,
        employee: employee.fullName,
        code: employee.employeeCode,
        department: employee.department,
        designation: employee.designation,
        base: employee.baseSalary,
        presentDays: data.presentDays,
        absentDays: data.absentDays,
        leaveDaysPaid: data.leaveDaysPaid,
        unpaidLeaveDays: data.unpaidLeaveDays,
        overtimeHours: data.overtimeHours,
        lateCount: data.lateCount,
        autoDeductions: data.calc.components.filter((c) => c.type === "deduction"),
        autoEarnings: data.calc.components.filter((c) => c.type === "earning"),
        adjustments,
        manualDeductions: adjustments.filter((a) => a.type === "deduction").reduce((s, a) => s + a.amount, 0),
        manualEarnings: adjustments.filter((a) => a.type === "earning").reduce((s, a) => s + a.amount, 0),
        gross: totals.grossSalary,
        totalDeductions: totals.totalDeductions,
        net: totals.netSalary,
      });
    }
    res.json({ period, generated, preview });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
