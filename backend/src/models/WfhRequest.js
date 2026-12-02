import mongoose from "mongoose";

const wfhRequestSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD (must be today or a future working day)
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
    },
    // Stage 1 — the requester's reporting manager acknowledges the request.
    // `status` stays "pending" until HR or an administrator gives the final
    // decision; a manager approval only forwards the request.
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
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: Date,
    decisionNote: String,
  },
  { timestamps: true }
);

// One pending/approved request per employee per day
wfhRequestSchema.index({ employee: 1, date: 1, status: 1 });

const WfhRequest = mongoose.models.WfhRequest || mongoose.model("WfhRequest", wfhRequestSchema);
export default WfhRequest;
