import mongoose from "mongoose";

// Append-only history for a task: every status change and progress update is
// recorded with who made it and when.
const taskUpdateSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    fromStatus: String,
    toStatus: String,
    progress: Number,
    note: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

taskUpdateSchema.index({ task: 1, createdAt: -1 });

const TaskUpdate = mongoose.models.TaskUpdate || mongoose.model("TaskUpdate", taskUpdateSchema);
export default TaskUpdate;
