import WorkingHours from "../models/WorkingHours.js";

// Defaults mirror the WorkingHours schema so callers never need to handle a
// missing policy document.
export const DEFAULT_POLICY = {
  officeStartTime: "09:00",
  officeEndTime: "18:00",
  lateThresholdMinutes: 15,
  standardHoursMinutes: 480,
  weekendDays: [0, 6],
  annualLeaveDays: 20,
  sickLeaveDays: 10,
  casualLeaveDays: 8,
  // Salary deductions applied when payroll is generated.
  latePenaltyAmount: 0, // flat PKR per late clock-in
  absenceDeductionPercent: 0, // % of one day's salary per unexcused absence
};

export const loadPolicy = async () => {
  const policy = await WorkingHours.findOne().lean();
  return { ...DEFAULT_POLICY, ...(policy || {}) };
};

/** Day of week (0 = Sunday) for a YYYY-MM-DD string, in server-local time. */
export const dowOf = (dateStr) => new Date(`${dateStr}T00:00:00`).getDay();

export const isWeekend = (dateStr, weekendDays = DEFAULT_POLICY.weekendDays) =>
  (weekendDays || DEFAULT_POLICY.weekendDays).includes(dowOf(dateStr));

export const isWorkingDay = (dateStr, weekendDays) =>
  /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !isWeekend(dateStr, weekendDays);

/** Local YYYY-MM-DD key — attendance rows are stored in this format. */
export const dateKeyOf = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Working-day keys (YYYY-MM-DD) from `from` to `to`, inclusive, weekends skipped. */
export const workingDayKeys = (from, to, weekendDays = DEFAULT_POLICY.weekendDays) => {
  const keys = [];
  const skip = new Set(weekendDays || DEFAULT_POLICY.weekendDays);
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (cursor <= end) {
    if (!skip.has(cursor.getDay())) keys.push(dateKeyOf(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
};

/** Last calendar day of a "YYYY-MM" period, as a YYYY-MM-DD key. */
export const periodEndKey = (period) => {
  const [year, month] = String(period).split("-").map(Number);
  return dateKeyOf(new Date(year, month, 0));
};
