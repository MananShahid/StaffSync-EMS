import Task from "../models/Task.js";
import TaskUpdate from "../models/TaskUpdate.js";
import User from "../models/User.js";
import Employee from "../models/Employee.js";
import Leave from "../models/Leave.js";
import { notify, logAudit } from "../utils/helpers.js";
import { managerScopeIds } from "../utils/access.js";

const ymd = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const addDays = (dateStr, days) => {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  return ymd(date);
};
const parseSkillList = (value) => {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  return [...new Set(raw.map((s) => String(s).trim()).filter(Boolean))].slice(0, 20);
};

// Can this user see/work on the task?
const taskAccess = async (user, task) => {
  if (["admin", "hr"].includes(user.role)) return true;
  if (String(task.assignedTo) === String(user._id)) return true;
  if (String(task.assignedBy) === String(user._id)) return true;
  return false;
};

// POST /api/tasks  (admin/manager) — assign work
export const createTask = async (req, res) => {
  try {
    const { title, description, assignedTo, priority = "medium", dueDate } = req.body;
    if (!title || !assignedTo) return res.status(400).json({ message: "Title and assignee are required" });

    const assignee = await User.findById(assignedTo);
    if (!assignee) return res.status(404).json({ message: "Assignee not found" });

    const requiredSkills = parseSkillList(req.body.requiredSkills);
    const assignmentReason = String(req.body.assignmentReason || "").trim().slice(0, 500);
    const overrideReason = String(req.body.overrideReason || "").trim().slice(0, 500);

    const task = await Task.create({
      title,
      description: description || "",
      assignedTo,
      assignedBy: req.user._id,
      priority,
      dueDate: dueDate || null,
      requiredSkills,
      assignmentReason,
      overrideReason,
      status: "todo",
    });

    await TaskUpdate.create({
      task: task._id,
      user: req.user._id,
      fromStatus: null,
      toStatus: "todo",
      progress: 0,
      note: "Assignment created",
    });

    await notify(
      assignedTo,
      "New work assigned",
      `${req.user.name} assigned you: "${title}"`,
      "system",
      "/app/my-tasks"
    );
    await logAudit(
      req,
      "task.assigned",
      title,
      `To ${assignee.name}${overrideReason ? ` — override: ${overrideReason}` : ""}`
    );
    res.status(201).json({ message: `Task assigned to ${assignee.name}`, task });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks — assignments I've given (admin/manager)
export const myAssignments = async (req, res) => {
  try {
    const tasks = await Task.find({ assignedBy: req.user._id })
      .populate({ path: "assignedTo", select: "name role avatarUrl", populate: { path: "employee", select: "profilePhoto" } })
      .sort({ createdAt: -1 });
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks/mine — work assigned to me
export const myTasks = async (req, res) => {
  try {
    const tasks = await Task.find({ assignedTo: req.user._id })
      .populate("assignedBy", "name role")
      .sort({ createdAt: -1 });
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks/:id — full task
export const getTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate({ path: "assignedTo", select: "name role avatarUrl", populate: { path: "employee", select: "profilePhoto" } })
      .populate("assignedBy", "name role");
    if (!task) return res.status(404).json({ message: "Task not found" });
    if (!(await taskAccess(req.user, task))) return res.status(403).json({ message: "Not your task" });
    res.json({ task });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/tasks/:id/status — assignee advances progress, assigner reviews
// Employees move work to "review"; only the assigner (or admin/HR) closes it.
export const updateStatus = async (req, res) => {
  try {
    const { status, progress, note } = req.body;
    if (status !== undefined && !["todo", "in-progress", "review", "completed"].includes(status))
      return res.status(400).json({ message: "Invalid status" });

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });
    if (!(await taskAccess(req.user, task))) return res.status(403).json({ message: "Not your task" });

    const isAssignee = String(task.assignedTo) === String(req.user._id);
    const isAssigner = String(task.assignedBy) === String(req.user._id);
    const isAdminHr = ["admin", "hr"].includes(req.user.role);

    // The review step is the manager's signature: the person doing the work
    // cannot approve their own completion.
    if (status === "completed" && !isAssigner && !isAdminHr)
      return res.status(403).json({ message: "Only the assigner can mark this task complete after review" });

    let nextProgress = task.progress || 0;
    if (progress !== undefined) {
      const n = Number(progress);
      if (!Number.isInteger(n) || n < 0 || n > 100)
        return res.status(400).json({ message: "Progress must be a whole number between 0 and 100" });
      nextProgress = n;
    }

    const fromStatus = task.status;
    const nextStatus = status ?? task.status;
    const changed = nextStatus !== fromStatus || nextProgress !== (task.progress || 0) || note;

    task.status = nextStatus;
    task.progress = nextStatus === "completed" ? 100 : nextProgress;
    if (nextStatus === "completed") {
      task.completedAt = new Date();
      task.reviewedBy = req.user._id;
      task.reviewedAt = new Date();
    } else if (fromStatus === "completed") {
      // Reopened — clear the sign-off.
      task.completedAt = undefined;
      task.reviewedBy = undefined;
      task.reviewedAt = undefined;
    }
    await task.save();

    if (changed) {
      await TaskUpdate.create({
        task: task._id,
        user: req.user._id,
        fromStatus,
        toStatus: nextStatus,
        progress: task.progress,
        note: note || "",
      });
    }

    const otherId = String(task.assignedTo) === String(req.user._id) ? task.assignedBy : task.assignedTo;
    if (nextStatus === "completed" && fromStatus !== "completed") {
      await notify(otherId, "Task completed", `"${task.title}" was reviewed and marked complete`, "system", "/app/assignments");
    }
    if (nextStatus === "review" && fromStatus !== "review") {
      await notify(task.assignedBy, "Task ready for review", `"${task.title}" was submitted for your review`, "system", "/app/assignments");
    }
    res.json({ message: `Task marked ${nextStatus}`, task });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks/:id/updates — progress history for anyone with task access
export const getTaskUpdates = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });
    if (!(await taskAccess(req.user, task))) return res.status(403).json({ message: "Not your task" });

    const updates = await TaskUpdate.find({ task: task._id })
      .populate("user", "name role")
      .sort({ createdAt: -1 });
    res.json({ updates });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/tasks/:id — assigner or admin
export const deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });
    const isAssigner = String(task.assignedBy) === String(req.user._id);
    if (!isAssigner && req.user.role !== "admin")
      return res.status(403).json({ message: "Only the assigner or an admin can delete" });

    await task.deleteOne();
    await logAudit(req, "task.deleted", task.title);
    res.json({ message: "Task deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks/employees — assignable users list
// Managers can only hand work to their department + direct reports.
export const assignableUsers = async (req, res) => {
  try {
    // Administrator accounts have no employee record, so they are never
    // assignment candidates. Managers are further restricted to their scope.
    const filter = { isActive: true, _id: { $ne: req.user._id }, employee: { $ne: null } };
    if (req.user.role === "manager") {
      filter.employee = { $in: await managerScopeIds(req.user.employee) };
    }
    const users = await User.find(filter)
      .select("name email role")
      .populate("employee", "fullName designation department")
      .sort({ name: 1 });
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/tasks/recommendations?requiredSkills=React,Node.js&dueDate=YYYY-MM-DD
// Ranks assignable people using skill fit (55), current active workload (30)
// and leave availability (15). With no skills selected the weights shift to
// workload/availability only. Every result carries its own explanation.
export const recommendAssignees = async (req, res) => {
  try {
    const requiredSkills = parseSkillList(req.query.requiredSkills);
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dueDate || ""))
      ? String(req.query.dueDate)
      : null;
    const today = ymd(new Date());
    const leaveWindowStart = dueDate || today;
    const leaveWindowEnd = dueDate || addDays(today, 14);

    const userFilter = { isActive: true, _id: { $ne: req.user._id } };
    if (req.user.role === "manager") {
      userFilter.employee = { $in: await managerScopeIds(req.user.employee) };
    }

    const users = await User.find(userFilter)
      .select("name email role")
      .populate("employee", "fullName department designation skills status");

    let candidates = users.filter((u) => u.employee && u.employee.status !== "resigned");
    if (req.query.department) {
      candidates = candidates.filter((u) => u.employee.department === String(req.query.department));
    }

    if (!candidates.length) {
      return res.json({
        recommendations: [],
        requiredSkills,
        dueDate,
        leaveWindow: { start: leaveWindowStart, end: leaveWindowEnd },
      });
    }

    const employeeIds = candidates.map((u) => u.employee._id);
    const userIds = candidates.map((u) => u._id);
    const [workloads, leaves] = await Promise.all([
      Task.aggregate([
        { $match: { assignedTo: { $in: userIds }, status: { $ne: "completed" } } },
        { $group: { _id: "$assignedTo", active: { $sum: 1 } } },
      ]),
      Leave.find({
        employee: { $in: employeeIds },
        status: { $in: ["approved", "pending"] },
        fromDate: { $lte: leaveWindowEnd },
        toDate: { $gte: leaveWindowStart },
      }).select("employee status fromDate toDate"),
    ]);

    const activeByUser = new Map(workloads.map((w) => [String(w._id), w.active]));
    const leaveByEmployee = new Map();
    for (const leave of leaves) {
      const key = String(leave.employee);
      const current = leaveByEmployee.get(key);
      if (!current || (current === "pending" && leave.status === "approved")) {
        leaveByEmployee.set(key, leave.status);
      }
    }
    const maxActive = Math.max(0, ...workloads.map((w) => w.active));

    const recommendations = candidates
      .map((user) => {
        const employee = user.employee;
        const employeeSkills = Array.isArray(employee.skills) ? employee.skills : [];
        const skillSet = new Set(employeeSkills.map((s) => String(s).toLowerCase()));
        const matchedSkills = requiredSkills.filter((s) => skillSet.has(s.toLowerCase()));
        const missingSkills = requiredSkills.filter((s) => !skillSet.has(s.toLowerCase()));
        const activeTasks = activeByUser.get(String(user._id)) || 0;
        const leaveStatus = leaveByEmployee.get(String(employee._id)) || null;

        const skillScore = requiredSkills.length
          ? 55 * (matchedSkills.length / requiredSkills.length)
          : 0;
        const workloadWeight = requiredSkills.length ? 30 : 65;
        const availabilityWeight = requiredSkills.length ? 15 : 35;
        const workloadScore = workloadWeight * (1 - activeTasks / Math.max(1, maxActive));
        const availabilityFactor =
          leaveStatus === "approved" ? 0 : leaveStatus === "pending" ? 0.45 : 1;
        const availabilityScore = availabilityWeight * availabilityFactor;
        const score = Math.round(skillScore + workloadScore + availabilityScore);

        const reasons = [];
        if (requiredSkills.length) {
          reasons.push(
            `${matchedSkills.length}/${requiredSkills.length} required skills matched${
              missingSkills.length ? ` · missing ${missingSkills.join(", ")}` : ""
            }`
          );
        } else {
          reasons.push("No specific skills required — ranked by workload and availability");
        }
        reasons.push(
          activeTasks === 0
            ? "No active tasks"
            : `${activeTasks} active task${activeTasks === 1 ? "" : "s"}`
        );
        if (leaveStatus === "approved") {
          reasons.push(
            dueDate ? "Approved leave overlaps the due date" : "Approved leave in the next 14 days"
          );
        } else if (leaveStatus === "pending") {
          reasons.push(
            dueDate ? "Pending leave overlaps the due date" : "Pending leave in the next 14 days"
          );
        }

        return {
          userId: user._id,
          name: user.name,
          role: user.role,
          employee: {
            _id: employee._id,
            fullName: employee.fullName,
            department: employee.department,
            designation: employee.designation,
            skills: employeeSkills,
          },
          score,
          breakdown: {
            skills: Math.round(skillScore),
            workload: Math.round(workloadScore),
            availability: Math.round(availabilityScore),
          },
          matchedSkills,
          missingSkills,
          activeTasks,
          leaveStatus,
          reasons,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score || a.activeTasks - b.activeTasks || a.name.localeCompare(b.name)
      );

    res.json({
      recommendations,
      requiredSkills,
      dueDate,
      leaveWindow: { start: leaveWindowStart, end: leaveWindowEnd },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
