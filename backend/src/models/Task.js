import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    // Skills required for the task, used to rank suggested assignees.
    requiredSkills: [{ type: String, trim: true }],
    // Why the chosen assignee was recommended, and why a manager overrode it.
    assignmentReason: { type: String, trim: true, maxlength: 500, default: "" },
    overrideReason: { type: String, trim: true, maxlength: 500, default: "" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    status: { type: String, enum: ["todo", "in-progress", "review", "completed"], default: "todo" },
    // Percentage reported by the assignee (0–100).
    progress: { type: Number, default: 0, min: 0, max: 100 },
    dueDate: Date,
    completedAt: Date,
    // Set when the assigner (or admin/HR) accepts the work after review.
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
  },
  { timestamps: true }
);

taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ assignedBy: 1 });

const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);
export default Task;
