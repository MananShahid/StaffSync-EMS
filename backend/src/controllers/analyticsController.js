import { fail } from "../utils/helpers.js";
import Payroll from "../models/Payroll.js";
import Task from "../models/Task.js";

// GET /api/reports/analytics — the payroll-history and project-timeline series
// the dashboards chart. The scope follows the caller's role: HR/admin see the
// whole organization, managers see the work they assigned, employees see their
// own pay slips and their own assignments.
export const dashboardAnalytics = async (req, res) => {
  try {
    const role = req.user.role;
    const orgWide = role === "admin" || role === "hr";
    const isApprover = orgWide || role === "manager";

    const group = {
      _id: "$period",
      total: { $sum: "$netSalary" },
      gross: { $sum: "$grossSalary" },
      deductions: { $sum: "$totalDeductions" },
      slips: { $sum: 1 },
    };

    const payrollPipeline = orgWide
      ? [{ $group: group }, { $sort: { _id: 1 } }]
      : [{ $match: { employee: req.user.employee } }, { $group: group }, { $sort: { _id: 1 } }];

    // Managers chart their own earnings (they are employees too) but only the
    // tasks they handed out; employees see only their own assignments.
    const taskFilter = orgWide
      ? {}
      : isApprover
        ? { assignedBy: req.user._id }
        : { assignedTo: req.user._id };

    const [payroll, tasks] = await Promise.all([
      req.user.employee || orgWide ? Payroll.aggregate(payrollPipeline) : [],
      Task.find(taskFilter)
        .populate("assignedTo", "name")
        .populate("assignedBy", "name")
        .sort({ dueDate: 1 })
        .limit(24)
        .lean(),
    ]);

    res.json({
      scope: orgWide ? "organization" : isApprover ? "team" : "self",
      currency: "PKR",
      payroll: payroll.map((p) => ({
        period: p._id,
        total: p.total,
        gross: p.gross,
        deductions: p.deductions,
        slips: p.slips,
      })),
      tasks: tasks.map((t) => ({
        _id: t._id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        start: t.createdAt,
        due: t.dueDate,
        completedAt: t.completedAt,
        assignee: t.assignedTo?.name || "Unassigned",
        owner: t.assignedBy?.name || "—",
      })),
    });
  } catch (err) {
    fail(res, err);
  }
};
