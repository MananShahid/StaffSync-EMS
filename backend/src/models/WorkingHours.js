import mongoose from "mongoose";

const workingHoursSchema = new mongoose.Schema(
  {
    // Office opening time — staff expected to be ready by this time
    officeStartTime: { type: String, default: "09:00" },
    // Office closing time — standard end of the working day
    officeEndTime: { type: String, default: "18:00" },
    // How many minutes past officeStartTime staff are allowed before
    // being marked late (grace period).  e.g. 15 → late after 09:15.
    lateThresholdMinutes: { type: Number, default: 15 },
    // Standard daily working minutes (used for overtime calculation).
    // 8h → 480
    standardHoursMinutes: { type: Number, default: 480 },
    // Days treated as weekend (0 = Sunday … 6 = Saturday).
    weekendDays: { type: [Number], default: [0, 6] },
    // Yearly leave entitlements used when an employee's balance is created.
    annualLeaveDays: { type: Number, default: 20 },
    sickLeaveDays: { type: Number, default: 10 },
    casualLeaveDays: { type: Number, default: 8 },
    // Salary deductions — applied when payroll is generated.
    // Flat PKR deducted for every late clock-in.
    latePenaltyAmount: { type: Number, default: 0 },
    // Share of one day's salary deducted for every unexcused absence.
    absenceDeductionPercent: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const WorkingHours =
  mongoose.models.WorkingHours || mongoose.model("WorkingHours", workingHoursSchema);

export default WorkingHours;
