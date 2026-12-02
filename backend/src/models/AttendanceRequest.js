import mongoose from "mongoose";

// An employee asks for a wrong/missing clock time to be corrected. The record
// is only changed after the routed approver approves it, and the original
// times are kept on the request for the audit trail.
const attendanceRequestSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    clockIn: { type: Date, required: true },
    clockOut: { type: Date, default: null },
    original: {
      clockIn: { type: Date, default: null },
      clockOut: { type: Date, default: null },
    },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ["pending", "approved", "rejected", "cancelled"], default: "pending" },
    // Single-level routing: employee → manager, manager → HR, HR → admin.
    route: { type: String, enum: ["manager", "hr", "admin"], default: "hr" },
    approverUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    decidedAt: Date,
    decisionNote: String,
  },
  { timestamps: true }
);

attendanceRequestSchema.index({ employee: 1, date: 1, status: 1 });
attendanceRequestSchema.index({ status: 1, route: 1 });

const AttendanceRequest =
  mongoose.models.AttendanceRequest || mongoose.model("AttendanceRequest", attendanceRequestSchema);
export default AttendanceRequest;
