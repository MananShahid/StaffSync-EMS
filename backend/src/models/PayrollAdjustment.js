import mongoose from "mongoose";
import { adjustmentSchema } from "./Payroll.js";

// Per-employee manual lines prepared BEFORE a period is generated. Payroll picks
// them up when it runs and copies them onto the pay slip it creates, so the HR
// and admin can review the whole period (attendance, automatic deductions and
// their own adjustments) in one place before any salary is issued.
const payrollAdjustmentSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    period: { type: String, required: true }, // YYYY-MM
    adjustments: [adjustmentSchema],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// One draft per employee per period
payrollAdjustmentSchema.index({ employee: 1, period: 1 }, { unique: true });

const PayrollAdjustment =
  mongoose.models.PayrollAdjustment || mongoose.model("PayrollAdjustment", payrollAdjustmentSchema);

export default PayrollAdjustment;
