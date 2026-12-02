import mongoose from "mongoose";

const appraisalRequestSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    employeeName: { type: String, required: true },
    employeeCode: { type: String, required: true },

    // The progress report the appraisal is based on
    report: { type: mongoose.Schema.Types.ObjectId, ref: "ProgressReport", required: true },
    reportPeriod: { type: String, required: true },

    // Employee's self-assessment (optional)
    selfAssessment: { type: String, trim: true, maxlength: 2000 },

    // Requested meeting date (optional)
    requestedMeetingDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/, default: null },

    status: {
      type: String,
      enum: ["submitted", "scheduled", "completed", "cancelled"],
      default: "submitted",
    },

    // Approver notes after the appraisal meeting
    approverNotes: { type: String, trim: true, default: "" },

    scheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    scheduledAt: Date,
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    completedAt: Date,
  },
  { timestamps: true }
);

appraisalRequestSchema.index({ employee: 1, createdAt: -1 });
appraisalRequestSchema.index({ status: 1 });

const AppraisalRequest =
  mongoose.models.AppraisalRequest ||
  mongoose.model("AppraisalRequest", appraisalRequestSchema);

export default AppraisalRequest;
