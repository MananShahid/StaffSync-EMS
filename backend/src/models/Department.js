import mongoose from "mongoose";

// Admin-managed department master data. `Employee.department` stores the name,
// which keeps existing queries/filters working; renaming a department updates
// every employee assigned to it in the same request.
const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 240, default: "" },
    // Managers are assigned to employees, not to departments: a manager's team
    // is Employee.reportingManager, and it may span departments.
    // Minimum share of the department that must remain available on a working
    // day. The coverage planner flags days below this percentage.
    minimumCoverage: { type: Number, default: 60, min: 0, max: 100 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Department = mongoose.models.Department || mongoose.model("Department", departmentSchema);
export default Department;
