import Notification from "../models/Notification.js";
import AuditLog from "../models/AuditLog.js";
import Email from "../models/Email.js";
import User from "../models/User.js";
import Employee from "../models/Employee.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import Payroll from "../models/Payroll.js";
import Task from "../models/Task.js";
import crypto from "crypto";
import { logAudit, sendEmail } from "../utils/helpers.js";
import { getAssetSummary } from "../utils/assets.js";
import { managerTeamFilter } from "../utils/access.js";
import { purgeUserAccount } from "../utils/purgeUserAccount.js";
import { generateTempPassword } from "../utils/password.js";


import { dateKey, monthKey } from "../utils/payroll.js";

// ---------- Notifications ----------
export const myNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(30);
    const unread = await Notification.countDocuments({ recipient: req.user._id, isRead: false });
    res.json({ notifications, unread });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const markRead = async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { isRead: true });
    res.json({ message: "Marked as read" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const markAllRead = () => async (req, res) => {
  try {
    await Notification.updateMany({ recipient: req.user._id }, { isRead: true });
    res.json({ message: "All notifications marked as read" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Opening the approval queue means the requests have been seen. Clear the
// unread "New leave request" alerts, including ones whose request has expired.
export const markLeaveQueueRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user._id, title: "New leave request", isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ message: "Leave notifications marked as read", updated: result.modifiedCount });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Admin analytics ----------
export const adminStats = async (req, res) => {
  try {
    // Employees have their own dashboard endpoints; org analytics is not theirs.
    if (req.user.role === "employee")
      return res.status(403).json({ message: "Organization analytics is not available for employee accounts" });

    // Managers get a team-scoped dashboard (no company payroll or audit data)
    if (req.user.role === "manager") {
      const me = req.user;
      const today = dateKey();
      const month = monthKey();

      // One rule for a manager's team everywhere: the employees an admin
      // assigned to them, regardless of department.
      const team = me.employee
        ? await Employee.find(managerTeamFilter(me.employee))
            .select("fullName employeeCode department user profilePhoto")
            .sort({ employeeCode: 1 })
        : [];
      const teamIds = team.map((t) => t._id);

      // No leave-approval count here: leave is reviewed by HR/admin, so a
      // manager has nothing to action on that front.
      const [presentToday, lateToday, onLeaveToday, openTasks] = await Promise.all([
        Attendance.countDocuments({ employee: { $in: teamIds }, date: today, status: "present" }),
        Attendance.countDocuments({ employee: { $in: teamIds }, date: today, status: "late" }),
        Attendance.countDocuments({ employee: { $in: teamIds }, date: today, status: "leave" }),
        Task.countDocuments({ assignedBy: me._id, status: { $ne: "completed" } }),
      ]);

      const records = teamIds.length
        ? await Attendance.find({ employee: { $in: teamIds }, date: { $gte: `${month}-01` } })
        : [];

      const teamAttendance = team.map((t) => {
        const recs = records.filter((r) => String(r.employee) === String(t._id));
        return {
          name: t.fullName,
          code: t.employeeCode,
          department: t.department,
          photo: t.profilePhoto?.url || "",
          present: recs.filter((r) => ["present", "late"].includes(r.status)).length,
          late: recs.filter((r) => r.status === "late").length,
          leave: recs.filter((r) => r.status === "leave").length,
          absent: recs.filter((r) => r.status === "absent").length,
        };
      });

      return res.json({
        role: "manager",
        cards: { teamMembers: team.length, presentToday, lateToday, onLeaveToday, openTasks },
        teamAttendance,
      });
    }

    // Admin / HR: full organization analytics. This must match the actionable
    // queue, so expired requests and the viewer's own request are excluded.
    const leaveFilter = { status: "pending", fromDate: { $gte: dateKey() } };
    if (req.user.role === "hr" && req.user.employee) {
      leaveFilter.employee = { $ne: req.user.employee };
    }

    const [totalEmployees, activeUsers, totalHr, totalManagers, inactiveUsers, pendingLeaves, todayPresent, todayLate, onLeaveToday, totalPayrollThisMonth, recentAudit, deptAgg, monthlyHires, assets] =
      await Promise.all([
        Employee.countDocuments({ status: { $ne: "resigned" } }),
        User.countDocuments({ isActive: true }),
        User.countDocuments({ role: "hr", isActive: true }),
        User.countDocuments({ role: "manager", isActive: true }),
        User.countDocuments({ isActive: false }),
        Leave.countDocuments(leaveFilter),
        Attendance.countDocuments({ date: dateKey(), status: "present" }),
        Attendance.countDocuments({ date: dateKey(), status: "late" }),
        Attendance.countDocuments({ date: dateKey(), status: "leave" }),
        Payroll.aggregate([
          { $match: { period: monthKey() } },
          { $group: { _id: null, total: { $sum: "$netSalary" } } },
        ]),
        AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(),
        Employee.aggregate([{ $group: { _id: "$department", count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
        Employee.aggregate([
          { $project: { month: { $dateToString: { format: "%Y-%m", date: "$joiningDate" } } } },
          { $group: { _id: "$month", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
          { $limit: 12 },
        ]),
        getAssetSummary(),
      ]);

    res.json({
      cards: {
        totalEmployees,
        activeUsers,
        totalHr,
        totalManagers,
        inactiveUsers,
        pendingLeaves,
        todayPresent,
        todayLate,
        onLeaveToday,
        payrollThisMonth: totalPayrollThisMonth[0]?.total || 0,
      },
      assets,
      recentAudit,
      deptAgg,
      monthlyHires,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Audit logs (admin) ----------
export const listAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const total = await AuditLog.countDocuments();
    const logs = await AuditLog.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    res.json({ logs, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Email outbox (admin) ----------
export const listEmails = async (req, res) => {
  try {
    const emails = await Email.find().sort({ createdAt: -1 }).limit(100);
    res.json({ emails });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- User management (admin) ----------
export const listUsers = async (req, res) => {
  try {
    // Administrator accounts are intentionally separate from staff accounts.
    // Only the super admin sees the admin roster, through /admin/admins.
    const users = await User.find({ role: { $ne: "admin" } })
      .select("-passwordHash")
      .populate("employee", "fullName employeeCode department");
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const toggleUserActive = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (String(user._id) === String(req.user._id))
      return res.status(400).json({ message: "You cannot deactivate your own account" });

    // Admin accounts are managed only by the super admin, and the super admin
    // cannot be disabled through this route.
    if (user.role === "admin") {
      if (!req.user.isSuperAdmin)
        return res.status(403).json({ message: "Only the super admin can manage administrator accounts" });
      if (user.isSuperAdmin)
        return res.status(400).json({ message: "The super admin account cannot be deactivated" });
    }

    user.isActive = !user.isActive;
    await user.save();
    await logAudit(req, user.isActive ? "user.activated" : "user.deactivated", user.email);
    res.json({ message: `User ${user.isActive ? "activated" : "deactivated"}`, user: { id: user._id, isActive: user.isActive } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Deleting an account is permanent: the login, the linked employee record and
// that employee's own history (attendance, leave, payroll, assets, teams) all
// go. Work they handed out is kept and re-attributed to the deleting admin.
export const deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (String(user._id) === String(req.user._id))
      return res.status(400).json({ message: "You cannot delete your own account" });

    // Administrator accounts live in a separate roster and are never deleted here.
    if (user.role === "admin" || user.isSuperAdmin)
      return res.status(403).json({ message: "Administrator accounts are managed separately" });

    const { employeeRemoved } = await purgeUserAccount(user._id, { actorId: req.user._id });
    await User.deleteOne({ _id: user._id });

    await logAudit(
      req,
      "user.deleted",
      user.email,
      `Role: ${user.role}${employeeRemoved ? " • employee record removed" : ""}`
    );
    res.json({ message: "Account and employee record deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Admin-triggered reset: replaces the password with a fresh one-time temporary
// password and emails it. Nothing about the account's role or data changes.
export const resetUserPassword = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (String(user._id) === String(req.user._id))
      return res.status(400).json({ message: "Use your profile page to change your own password" });
    if (user.role === "admin")
      return res.status(403).json({ message: "Administrator accounts are managed separately" });

    const tempPassword = generateTempPassword();
    user.passwordHash = tempPassword; // hashed by the User model's pre-save hook
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    // Whoever is signed in as this user is signed out; they must use the new
    // temporary password, which issues a fresh session and then only unlocks
    // the change-password screen until they choose their own.
    user.mustChangePassword = true;
    user.endSessions();
    await user.save();

    await sendEmail("passwordReset", user.email, user, tempPassword);
    await logAudit(req, "user.passwordReset", user.email);

    res.json({
      message: `Temporary password generated for ${user.name}. They must set their own password at first sign-in. Email ${process.env.SMTP_HOST ? "sent" : "captured in the Outbox"}.`,
      tempPassword,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const changeUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    // Admin is an executive/owner role and is never assignable from user
    // management: only employee, manager and hr can be handed out.
    if (!["hr", "manager", "employee"].includes(role))
      return res.status(400).json({ message: "Role must be employee, manager or hr" });

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.role === "admin")
      return res.status(400).json({ message: "The admin role cannot be changed" });
    if (String(user._id) === String(req.user._id))
      return res.status(400).json({ message: "You cannot change your own role" });

    user.role = role;
    await user.save();
    await logAudit(req, "user.roleChanged", user.email, `New role: ${role}`);
    res.json({ message: `Role updated to ${role}`, user: { id: user._id, role: user.role } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Administrator accounts (super admin only) ----------
// Admins are User accounts without Employee records: they do not appear in
// employee counts, payroll, attendance or leave balances.
export const listAdmins = async (req, res) => {
  try {
    const admins = await User.find({ role: "admin" })
      .select("-passwordHash")
      .sort({ isSuperAdmin: -1, createdAt: 1 });
    res.json({ admins });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const createAdmin = async (req, res) => {
  try {
    if (!req.user.isSuperAdmin)
      return res.status(403).json({ message: "Only the super admin can add administrators" });

    const name = String(req.body?.name || req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!name) return res.status(400).json({ message: "Name is required" });
    if (name.length > 80) return res.status(400).json({ message: "Name must be 80 characters or fewer" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ message: "Enter a valid email address" });
    if (await User.findOne({ email }))
      return res.status(409).json({ message: "A user with this email already exists" });

    const tempPassword = generateTempPassword();
    const admin = await User.create({
      name,
      email,
      passwordHash: tempPassword,
      role: "admin",
      isSuperAdmin: false,
      tourCompleted: true,
      // The welcome email carries a generated password; the new admin sets
      // their own before the workspace opens up.
      mustChangePassword: true,
    });

    await sendEmail("welcome", email, admin, tempPassword);
    await logAudit(req, "admin.created", email);

    const safe = admin.toObject();
    delete safe.passwordHash;
    res.status(201).json({
      message: `Administrator ${email} created. Welcome email captured in the Outbox.`,
      admin: safe,
      tempPassword,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Only one person holds super-admin authority. Transferring it demotes the
// current super admin to a regular admin in the same operation.
export const transferSuperAdmin = async (req, res) => {
  try {
    if (!req.user.isSuperAdmin)
      return res.status(403).json({ message: "Only the super admin can transfer super-admin authority" });

    const current = await User.findById(req.user._id);
    const target = await User.findById(req.params.id);
    if (!current) return res.status(404).json({ message: "Current account not found" });
    if (!target) return res.status(404).json({ message: "Administrator not found" });
    if (target.role !== "admin")
      return res.status(400).json({ message: "Super-admin authority can only be transferred to an administrator" });
    if (String(target._id) === String(current._id))
      return res.status(400).json({ message: "You already hold super-admin authority" });
    if (!target.isActive)
      return res.status(400).json({ message: "Activate this administrator before transferring authority" });
    if (target.isSuperAdmin)
      return res.status(400).json({ message: "This administrator already has super-admin authority" });

    // Unset the old flag first so the partial unique index remains valid, then
    // promote the target. If promotion fails, restore the old super admin.
    current.isSuperAdmin = false;
    await current.save();
    try {
      target.isSuperAdmin = true;
      await target.save();
    } catch (err) {
      current.isSuperAdmin = true;
      await current.save();
      throw err;
    }

    await logAudit(
      req,
      "admin.superAdminTransferred",
      target.email,
      `From ${current.email}`
    );
    res.json({
      message: `Super-admin authority transferred to ${target.name}`,
      admin: { id: target._id, isSuperAdmin: true },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
