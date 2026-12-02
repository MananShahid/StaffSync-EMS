import mongoose from "mongoose";

const progressReportSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    // e.g. "2026-10" for the month to date, or a free-form label
    period: { type: String, required: true },

    summary: { type: String, required: true },

    metrics: {
      presentDays: { type: Number, default: 0 },
      lateDays: { type: Number, default: 0 },
      leaveDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 },
      // Working days the employee was expected in, and attendance measured
      // against them (approved leave excluded from the rate).
      workingDays: { type: Number, default: 0 },
      attendanceRate: { type: Number, default: null },
      overtimeHours: { type: Number, default: 0 },
      tasksCompleted: { type: Number, default: 0 },
      tasksOpen: { type: Number, default: 0 },
      netSalary: { type: Number, default: 0 },
    },

    highlights: [{ type: String }],
    concerns: [{ type: String }],

    // "local-rules" always works without any API key; "gemini" when a key is configured
    source: { type: String, enum: ["local-rules", "gemini"], default: "local-rules" },

    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    sharedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

progressReportSchema.index({ employee: 1, createdAt: -1 });

const ProgressReport =
  mongoose.models.ProgressReport || mongoose.model("ProgressReport", progressReportSchema);
export default ProgressReport;