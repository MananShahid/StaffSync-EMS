import mongoose from "mongoose";

// Job titles / positions managed by an admin. Employee.designation stores the
// title as text so older free-text records keep working. A designation belongs
// to one department so employee forms can offer only relevant job titles.
const designationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, unique: true, maxlength: 80 },
    department: { type: String, trim: true, maxlength: 80, index: true, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Designation = mongoose.models.Designation || mongoose.model("Designation", designationSchema);
export default Designation;
