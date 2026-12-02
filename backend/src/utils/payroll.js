// Central payroll calculation — single source of truth for the salary formula.
// net = base + overtime + allowances - deductions
//   overtime      = overtimeHours × (base / WORKING_DAYS / 8) × OVERTIME_MULTIPLIER
//   unpaid leave  = (base / WORKING_DAYS) × unpaidDays
//   late penalty  = lateCount × latePenaltyAmount (policy, flat PKR per late arrival)
//   absence       = absentDays × dailyRate × absenceDeductionPercent / 100 (policy)

const WORKING_DAYS = Number(process.env.WORKING_DAYS_PER_MONTH || 22);
const OT_MULTIPLIER = Number(process.env.OVERTIME_MULTIPLIER || 1.5);
// Legacy env fallback, used only when the caller does not pass the policy value.
const LATE_PENALTY = Number(process.env.LATE_PENALTY || 0);

export const computePayroll = ({
  baseSalary,
  overtimeHours = 0,
  unpaidLeaveDays = 0,
  lateCount = 0,
  absentDays = 0,
  allowances = [],
  latePenaltyAmount = LATE_PENALTY,
  absenceDeductionPercent = 0,
}) => {
  const dailyRate = baseSalary / WORKING_DAYS;
  const hourlyRate = dailyRate / 8;

  const overtimeAmount = Math.round(overtimeHours * hourlyRate * OT_MULTIPLIER);
  const unpaidLeaveDeduction = Math.round(unpaidLeaveDays * dailyRate);
  const latePenalty = Math.round(lateCount * Number(latePenaltyAmount || 0));
  const absenceDeduction = Math.round(
    (absentDays * dailyRate * Number(absenceDeductionPercent || 0)) / 100
  );

  const components = [
    { label: `Overtime (${overtimeHours}h @ ${OT_MULTIPLIER}x)`, amount: overtimeAmount, type: "earning" },
    ...allowances.map((a) => ({ label: a.label, amount: Math.round(a.amount), type: "earning" })),
    { label: `Unpaid leave (${unpaidLeaveDays} day(s))`, amount: unpaidLeaveDeduction, type: "deduction" },
    { label: `Late penalty (${lateCount} time(s))`, amount: latePenalty, type: "deduction" },
    {
      label: `Absence (${absentDays} day(s) · ${Number(absenceDeductionPercent || 0)}% of daily rate)`,
      amount: absenceDeduction,
      type: "deduction",
    },
  ].filter((c) => c.amount > 0);

  const grossSalary = baseSalary + components.filter((c) => c.type === "earning").reduce((s, c) => s + c.amount, 0);
  const totalDeductions = components.filter((c) => c.type === "deduction").reduce((s, c) => s + c.amount, 0);
  const netSalary = grossSalary - totalDeductions;

  return { dailyRate: Math.round(dailyRate), hourlyRate: Math.round(hourlyRate), components, grossSalary, totalDeductions, netSalary };
};

// Re-price a slip from its stored automatic components plus the manual lines
// HR/admin added. Used when a slip is adjusted after generation, so the totals
// always match what the pay slip PDF prints.
export const totalsWithAdjustments = ({ baseSalary = 0, components = [], adjustments = [] }) => {
  const sum = (rows, type) =>
    rows.filter((r) => r.type === type).reduce((s, r) => s + Number(r.amount || 0), 0);

  const earnings = sum(components, "earning") + sum(adjustments, "earning");
  const deductions = sum(components, "deduction") + sum(adjustments, "deduction");
  const grossSalary = baseSalary + earnings;
  const totalDeductions = deductions;
  return { grossSalary, totalDeductions, netSalary: grossSalary - totalDeductions };
};

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
