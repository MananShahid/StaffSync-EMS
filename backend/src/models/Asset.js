import mongoose from "mongoose";

const assetAssignmentSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    assignedAt: { type: Date, default: Date.now, required: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    returnedAt: { type: Date, default: null },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { _id: true }
);

// Company asset inventory. Assignment history is the only place holder data is
// stored; the current holder is derived from the open (unreturned) entry.
const assetSchema = new mongoose.Schema(
  {
    assetTag: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: "Other", trim: true },
    serial: { type: String, trim: true, default: "" },
    purchaseDate: Date,
    value: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["available", "assigned", "maintenance", "retired"],
      default: "available",
    },
    assignments: { type: [assetAssignmentSchema], default: [] },
  },
  { timestamps: true }
);

assetSchema.index({ status: 1 });
assetSchema.index({ "assignments.employee": 1 });
assetSchema.index({ "assignments.returnedAt": 1 });

const Asset = mongoose.models.Asset || mongoose.model("Asset", assetSchema);
export default Asset;
