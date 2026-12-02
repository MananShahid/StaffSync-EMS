import mongoose from "mongoose";

const complaintSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    employeeName: { type: String, required: true },
    employeeCode: { type: String, required: true },

    // Confidential complaints are hidden from line managers and only visible to admin/HR.
    confidential: { type: Boolean, default: false },

    category: {
      type: String,
      enum: [
        "workplace-culture",
        "harassment",
        "discrimination",
        "manager-issue",
        "payroll-salary",
        "attendance-leaves",
        "facility-safety",
        "policy",
        "other",
      ],
      required: true,
    },

    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true },

    // Optional: attach the related progress report so HR has context
    relatedReportId: { type: mongoose.Schema.Types.ObjectId, ref: "ProgressReport", default: null },

    status: {
      type: String,
      enum: ["submitted", "acknowledged", "under-review", "resolved", "closed"],
      default: "submitted",
    },

    // Internal notes visible only to admin/HR
    internalNotes: { type: String, default: "" },

    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt: Date,
  },
  { timestamps: true }
);

complaintSchema.index({ employee: 1, createdAt: -1 });
complaintSchema.index({ status: 1 });

const Complaint =
  mongoose.models.Complaint || mongoose.model("Complaint", complaintSchema);

export default Complaint;
