import mongoose from "mongoose";

const candidateSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    position: { type: String, required: true, trim: true },
    department: { type: String, trim: true },
    source: { type: String, trim: true },
    expectedSalary: { type: Number, min: 0 },
    stage: {
      type: String,
      enum: ["applied", "screening", "interview", "offer", "hired", "rejected"],
      default: "applied",
    },
    notes: { type: String, trim: true },
    appliedAt: { type: Date, default: Date.now },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    hiredEmployee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    hiredAt: Date,
  },
  { timestamps: true }
);

candidateSchema.index({ email: 1 });
candidateSchema.index({ stage: 1 });

const Candidate = mongoose.models.Candidate || mongoose.model("Candidate", candidateSchema);
export default Candidate;
