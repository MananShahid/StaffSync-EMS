import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD (server-local)
    clockIn: Date,
    clockOut: Date,
    status: {
      type: String,
      enum: ["present", "late", "absent", "leave", "holiday", "weekend", "workFromHome"],
      default: "present",
    },
    minutesWorked: { type: Number, default: 0 },
    minutesLate: { type: Number, default: 0 },
    overtimeMinutes: { type: Number, default: 0 },
    note: String,

    // Work-from-home request tracking (employee self-service)
    wfhRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WfhRequest",
      default: null,
    },
    wfhStatus: {
      type: String,
      enum: ["none", "requested", "approved", "rejected"],
      default: "none",
    },
  },
  { timestamps: true }
);

// One record per employee per day
attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });

const Attendance = mongoose.models.Attendance || mongoose.model("Attendance", attendanceSchema);

/** True when the day is being worked remotely under an approved WFH request. */
export const isWfh = (r) => r?.wfhStatus === "approved" || r?.status === "workFromHome";

export default Attendance;
