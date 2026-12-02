import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    name: String,
    url: String,
    publicId: String, // Cloudinary public id (or local path when using disk fallback)
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const employeeSchema = new mongoose.Schema(
  {
    employeeCode: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true, sparse: true },

    // Personal info
    fullName: { type: String, required: true },
    dateOfBirth: Date,
    gender: { type: String, enum: ["male", "female", "other"] },
    phone: String,
    address: String,
    profilePhoto: { url: String, publicId: String },
    // Self-service CV / résumé upload (one current file, replaced on re-upload)
    cv: {
      url: String,
      name: String,
      uploadedAt: Date,
    },

    // Job info
    // Name of an admin-managed Department record (kept as a string so existing
    // records and filters stay valid when a department is renamed).
    department: { type: String, required: true, trim: true },
    designation: { type: String, required: true },
    joiningDate: { type: Date, required: true },
    employmentType: { type: String, enum: ["full-time", "part-time", "intern", "contract"], default: "full-time" },
    status: { type: String, enum: ["active", "on-leave", "resigned"], default: "active" },
    reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },

    // Compensation
    baseSalary: { type: Number, required: true, min: 0 },

    // Emergency contact
    emergencyContact: {
      name: String,
      relationship: String,
      phone: String,
    },

    // Skills used by the workload-aware task assignment engine.
    skills: [{ type: String, trim: true }],

    // Official documents. Assigned assets live in the Asset collection.
    documents: [documentSchema],

    // Leave balances live in the LeaveBalance collection (per employee, per year).
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

employeeSchema.virtual("tenureYears").get(function () {
  if (!this.joiningDate) return 0;
  return ((Date.now() - this.joiningDate.getTime()) / (365.25 * 24 * 3600 * 1000)).toFixed(1);
});

const Employee = mongoose.models.Employee || mongoose.model("Employee", employeeSchema);
export default Employee;
