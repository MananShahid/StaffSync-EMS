import mongoose from "mongoose";

const componentSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    amount: { type: Number, required: true },
    type: { type: String, enum: ["earning", "deduction"], required: true },
  },
  { _id: false }
);

// Manual lines HR/admin add to one employee's slip after generation, e.g. a
// late-arrival or absence deduction agreed case by case. They sit beside the
// automatically calculated components so the original figures stay auditable.
export const adjustmentSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    amount: { type: Number, required: true },
    type: { type: String, enum: ["earning", "deduction"], required: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const payrollSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    period: { type: String, required: true }, // YYYY-MM
    baseSalary: { type: Number, required: true },
    components: [componentSchema], // overtime, allowances, deductions...
    adjustments: [adjustmentSchema], // manual per-employee lines added by HR/admin
    grossSalary: { type: Number, required: true },
    totalDeductions: { type: Number, required: true },
    netSalary: { type: Number, required: true },
    presentDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    leaveDaysPaid: { type: Number, default: 0 },
    unpaidLeaveDays: { type: Number, default: 0 },
    overtimeHours: { type: Number, default: 0 },
    lateCount: { type: Number, default: 0 },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    generatedAt: { type: Date, default: Date.now },
    pdfUrl: String, // authenticated download route for the generated pay slip
    pdfFile: String, // generated file name inside backend/data/payslips
  },
  { timestamps: true }
);

// One pay slip per employee per period
payrollSchema.index({ employee: 1, period: 1 }, { unique: true });

const Payroll = mongoose.models.Payroll || mongoose.model("Payroll", payrollSchema);
export default Payroll;
