import WorkingHours from "../models/WorkingHours.js";
import { logAudit } from "../utils/helpers.js";
import { loadPolicy } from "../utils/policy.js";

// Returns the single working-hours policy document, creating a seeded default
// if none exists yet. Defaults are spread in so fields added after the
// document was created are still returned.
const getPolicy = async () => {
  const existing = await WorkingHours.findOne().lean();
  if (!existing) await WorkingHours.create({});
  return loadPolicy();
};

// GET /api/working-hours  (admin only — read)
export const getWorkingHours = async (req, res) => {
  try {
    const policy = await getPolicy();
    res.json({ policy });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/working-hours  (admin only — update)
// Body: { officeStartTime, officeEndTime, lateThresholdMinutes, standardHoursMinutes,
//         latePenaltyAmount, absenceDeductionPercent, ... }
export const updateWorkingHours = async (req, res) => {
  try {
    let policy = await WorkingHours.findOne();
    if (!policy) {
      policy = await WorkingHours.create({});
    }

    const next = {
      officeStartTime: req.body?.officeStartTime ?? policy.officeStartTime,
      officeEndTime: req.body?.officeEndTime ?? policy.officeEndTime,
      lateThresholdMinutes: req.body?.lateThresholdMinutes ?? policy.lateThresholdMinutes,
      standardHoursMinutes: req.body?.standardHoursMinutes ?? policy.standardHoursMinutes,
      weekendDays: req.body?.weekendDays ?? policy.weekendDays ?? [0, 6],
      annualLeaveDays: req.body?.annualLeaveDays ?? policy.annualLeaveDays ?? 20,
      sickLeaveDays: req.body?.sickLeaveDays ?? policy.sickLeaveDays ?? 10,
      casualLeaveDays: req.body?.casualLeaveDays ?? policy.casualLeaveDays ?? 8,
      latePenaltyAmount: req.body?.latePenaltyAmount ?? policy.latePenaltyAmount ?? 0,
      absenceDeductionPercent:
        req.body?.absenceDeductionPercent ?? policy.absenceDeductionPercent ?? 0,
    };

    // --- validation ---
    const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;

    if (!timeRe.test(String(next.officeStartTime).trim()))
      return res.status(400).json({ message: "officeStartTime must be HH:MM (00:00–23:59)" });
    if (!timeRe.test(String(next.officeEndTime).trim()))
      return res.status(400).json({ message: "officeEndTime must be HH:MM (00:00–23:59)" });

    const startM = toMinutes(next.officeStartTime);
    const endM = toMinutes(next.officeEndTime);
    if (endM === startM)
      return res.status(400).json({ message: "officeEndTime must differ from officeStartTime" });
    // Allow overnight span (e.g. 22:00 → 06:00); otherwise require end after start.
    if (endM <= startM && startM <= 720)
      return res.status(400).json({ message: "officeEndTime must be after officeStartTime" });

    if (
      !Number.isInteger(next.lateThresholdMinutes) ||
      next.lateThresholdMinutes < 0 ||
      next.lateThresholdMinutes > 480
    )
      return res.status(400).json({ message: "lateThresholdMinutes must be an integer 0–480" });

    if (
      !Number.isInteger(next.standardHoursMinutes) ||
      next.standardHoursMinutes < 60 ||
      next.standardHoursMinutes > 720
    )
      return res.status(400).json({ message: "standardHoursMinutes must be an integer 60–720" });

    // Weekend configuration: unique day numbers 0–6, at least one and never all seven.
    if (!Array.isArray(next.weekendDays))
      return res.status(400).json({ message: "weekendDays must be an array of day numbers" });
    const weekendDays = [...new Set(next.weekendDays.map(Number))].sort((a, b) => a - b);
    if (
      weekendDays.length < 1 ||
      weekendDays.length > 6 ||
      weekendDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
    )
      return res.status(400).json({ message: "weekendDays must contain 1–6 unique days (0 = Sunday … 6 = Saturday)" });

    for (const key of ["annualLeaveDays", "sickLeaveDays", "casualLeaveDays"]) {
      const n = Number(next[key]);
      if (!Number.isInteger(n) || n < 0 || n > 365)
        return res.status(400).json({ message: `${key} must be an integer 0–365` });
      next[key] = n;
    }

    // Salary deductions: a flat amount per late arrival, and a share of one
    // day's salary per unexcused absence.
    const latePenalty = Number(next.latePenaltyAmount);
    if (!Number.isFinite(latePenalty) || latePenalty < 0 || latePenalty > 1_000_000)
      return res.status(400).json({ message: "latePenaltyAmount must be between 0 and 1,000,000" });
    const absencePercent = Number(next.absenceDeductionPercent);
    if (!Number.isFinite(absencePercent) || absencePercent < 0 || absencePercent > 200)
      return res.status(400).json({ message: "absenceDeductionPercent must be between 0 and 200" });
    next.latePenaltyAmount = latePenalty;
    next.absenceDeductionPercent = absencePercent;

    policy.officeStartTime = String(next.officeStartTime).trim();
    policy.officeEndTime = String(next.officeEndTime).trim();
    policy.lateThresholdMinutes = next.lateThresholdMinutes;
    policy.standardHoursMinutes = next.standardHoursMinutes;
    policy.weekendDays = weekendDays;
    policy.annualLeaveDays = next.annualLeaveDays;
    policy.sickLeaveDays = next.sickLeaveDays;
    policy.casualLeaveDays = next.casualLeaveDays;
    policy.latePenaltyAmount = next.latePenaltyAmount;
    policy.absenceDeductionPercent = next.absenceDeductionPercent;
    await policy.save();

    await logAudit(
      req,
      "workingHours.updated",
      "Working Hours Policy",
      JSON.stringify(next)
    );

    res.json({ message: "Working hours policy updated", policy });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const toMinutes = (hhmm) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm).trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
