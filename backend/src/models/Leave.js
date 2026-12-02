import mongoose from "mongoose";

const leaveSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    type: { type: String, enum: ["annual", "sick", "casual", "unpaid"], required: true },
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },
    days: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ["pending", "approved", "rejected", "cancelled"], default: "pending" },
    // Legacy single-level routing hints, kept for old records. Approval itself
    // is decided by managerApproval (stage 1) + approver (stage 2).
    route: { type: String, enum: ["manager", "hr", "admin"], default: "hr" },
    approverUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    // Stage 1 — the requester's reporting manager acknowledges the request.
    // Approving it only forwards the request; it never changes `status` to
    // "approved", because HR or an administrator gives the final decision.
    managerApproval: {
      status: {
        type: String,
        enum: ["not_required", "pending", "approved", "rejected"],
        default: "pending",
      },
      manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      decidedAt: Date,
      note: String,
    },
    // Stage 2 — the HR/admin user who gave the final decision.
    approver: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reminderSentAt: Date,
    decidedAt: Date,
    decisionNote: String,
  },
  { timestamps: true }
);

leaveSchema.index({ employee: 1, status: 1 });
leaveSchema.index({ status: 1 });

const Leave = mongoose.models.Leave || mongoose.model("Leave", leaveSchema);
export default Leave;
