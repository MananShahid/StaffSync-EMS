import { Router } from "express";
import express from "express";
import multer from "multer";
import mongoose from "mongoose";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

import { protect, requireRole, requireSuperAdmin } from "../middleware/auth.js";
import {
  loginLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  contactLimiter,
} from "../middleware/security.js";
import * as auth from "../controllers/authController.js";
import * as employees from "../controllers/employeeController.js";
import * as assets from "../controllers/assetController.js";
import * as attendance from "../controllers/attendanceController.js";
import * as wfh from "../controllers/wfhController.js";
import * as leaves from "../controllers/leaveController.js";
import * as payroll from "../controllers/payrollController.js";
import * as admin from "../controllers/notificationController.js";
import * as wh from "../controllers/workingHoursController.js";
import * as tasks from "../controllers/taskController.js";
import * as chat from "../controllers/chatController.js";
import * as progress from "../controllers/progressController.js";
import * as complaints from "../controllers/complaintController.js";
import * as appraisals from "../controllers/appraisalController.js";
import * as teams from "../controllers/teamController.js";
import * as analytics from "../controllers/analyticsController.js";
import * as org from "../controllers/organizationController.js";
import * as recruitment from "../controllers/recruitmentController.js";
import * as coverage from "../controllers/coverageController.js";
import { submitContact } from "../controllers/publicController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();

// Route params that name a Mongo record. A value that cannot be an ObjectId
// (a typo'd or unknown path, e.g. GET /api/tasks/assignable) would otherwise
// reach Model.findById and throw a CastError, which surfaces as a 500. Reject
// it here as a missing record instead.
const objectIdParam = (req, res, next, value) => {
  if (!mongoose.isValidObjectId(value)) return res.status(404).json({ message: "Not found" });
  next();
};
router.param("id", objectIdParam);
router.param("employeeId", objectIdParam);

const approvers = [protect, requireRole("admin", "hr", "manager")];
// Work assignment is a manager/admin responsibility; HR must not hand out work.
const taskAssigners = [protect, requireRole("admin", "manager")];
// Admin and HR share payroll: both generate, adjust and delete pay slips, while
// the deduction policy itself stays admin-owned (see /working-hours).
const admins = [protect, requireRole("admin", "hr")];
const adminOnly = [protect, requireRole("admin")];

// ---------- multipart setup for document uploads ----------
const uploadsDir = path.join(__dirname, "../../uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    // Never trust the client-supplied name: it can contain path segments, and
    // the original name is already kept as the document's display name.
    filename: (req, file, cb) =>
      cb(null, `doc-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf|jpe?g|png|docx?/.test(file.mimetype);
    cb(ok ? null : new Error("Only PDF, images and Word documents are allowed"), ok);
  },
});

// Profile picture and CV are self-service, so they get their own tighter
// type/size limits instead of the general document bucket.
const profilePhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) =>
      cb(null, `avatar-${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error("Profile picture must be a JPG, PNG or WebP image"), ok);
  },
});

const cvUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) =>
      cb(null, `cv-${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    cb(allowed.includes(file.mimetype) ? null : new Error("CV must be a PDF or Word document"), allowed.includes(file.mimetype));
  },
});

// Convert multer failures (size/type) into a clean 400 JSON response.
const handleUpload = (middleware, tooLargeMessage) => (req, res, next) =>
  middleware(req, res, (err) => {
    if (!err) return next();
    const message =
      err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE" ? tooLargeMessage : err.message;
    return res.status(400).json({ message });
  });

// ---------- Health ----------
router.get("/health", (req, res) =>
  res.json({
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    uptimeSeconds: Math.round(process.uptime()),
    time: new Date().toISOString(),
  })
);

// ---------- Auth ----------
// Public (no auth) — website contact form, lands in the Email Outbox
router.post("/contact", contactLimiter, submitContact);

router.post("/auth/login", loginLimiter, auth.login);
router.post("/auth/forgot-password", forgotPasswordLimiter, auth.forgotPassword);
router.post("/auth/reset-password", resetPasswordLimiter, auth.resetPassword);
router.get("/auth/me", protect, auth.me);
router.put("/auth/profile", adminOnly, auth.updateAdminProfile);
router.post("/auth/logout", protect, auth.logout);
router.post("/auth/change-password", protect, auth.changePassword);
router.post(
  "/auth/avatar",
  protect,
  handleUpload(profilePhotoUpload.single("photo"), "Profile picture must be 2 MB or smaller"),
  auth.uploadAvatar
);
router.post("/auth/tour-complete", protect, auth.completeTour);

// ---------- Employees ----------
router.get("/employees", approvers, employees.listEmployees);
router.get("/employees/me", protect, employees.getEmployee);
// Cheap revision stamp polled by the client; must stay before /employees/:id.
router.get("/employees/revision", protect, employees.employeeRevision);
router.post(
  "/employees/me/photo",
  protect,
  handleUpload(profilePhotoUpload.single("photo"), "Profile picture must be 2 MB or smaller"),
  employees.uploadMyPhoto
);
router.post(
  "/employees/me/cv",
  protect,
  handleUpload(cvUpload.single("cv"), "CV must be 5 MB or smaller"),
  employees.uploadMyCv
);
router.get("/employees/:id/work", protect, employees.getEmployeeWork);
router.get("/employees/:id", protect, employees.getEmployee);
router.post("/employees", admins, employees.createEmployee);
router.put("/employees/:id", admins, employees.updateEmployee);
router.post("/employees/:id/toggle-status", admins, employees.toggleEmployeeStatus);
router.post("/employees/:id/documents", protect, upload.single("file"), employees.uploadDocument);

// ---------- Asset inventory ----------
// The proposal gives HR the inventory (record, assign and return assets), so
// admin and HR share every asset action.
router.get("/assets", admins, assets.listAssets);
router.get("/assets/summary", admins, assets.assetSummary);
router.post("/assets", admins, assets.createAsset);
router.put("/assets/:id", admins, assets.updateAsset);
router.delete("/assets/:id", admins, assets.deleteAsset);
router.post("/assets/:id/assign", admins, assets.assignAsset);
router.post("/assets/:id/return", admins, assets.returnAsset);
// Managers announce to their own department only (enforced in the controller)
router.post("/announcements", approvers, employees.sendAnnouncement);

// ---------- Attendance ----------
router.post("/attendance/clock-in", protect, attendance.clockIn);
router.post("/attendance/clock-out", protect, attendance.clockOut);
router.get("/attendance/me", protect, attendance.myAttendance);
router.get("/attendance/today", protect, attendance.todayStatus);
router.get("/attendance", approvers, attendance.allAttendance);
router.get("/attendance/summary", approvers, attendance.attendanceSummary);
// Admin/HR can correct a clock-in/clock-out time (reason required, audited)
router.put("/attendance/:id/times", admins, attendance.updateTimes);

// Attendance correction requests — employee submits, routed approver decides
router.post("/attendance/requests", protect, attendance.requestCorrection);
router.get("/attendance/requests/me", protect, attendance.myCorrections);
router.get("/attendance/requests", approvers, attendance.listCorrections);
router.put("/attendance/requests/:id/decide", approvers, attendance.decideCorrection);
router.post("/attendance/requests/:id/cancel", protect, attendance.cancelCorrection);

// ---------- Work from home requests (manager stage, then HR/admin final) ----------
router.post("/attendance/wfh-request", protect, wfh.requestWfh);
router.get("/attendance/wfh/me", protect, wfh.myWfh);
router.get("/attendance/wfh", approvers, wfh.listWfh);
router.put("/attendance/wfh/:id/decide", approvers, wfh.decideWfh);
router.post("/attendance/wfh/:id/cancel", protect, wfh.cancelWfh);

// ---------- Leave ----------
router.post("/leave", protect, leaves.applyLeave);
router.get("/leave/me", protect, leaves.myLeaves);
router.get("/leave/balances", protect, leaves.myBalances);
// Two-stage leave approval: the reporting manager acknowledges first, then HR
// or an admin gives the final decision. Managers see their team's queue; HR and
// admin see every request.
router.get("/leave", approvers, leaves.listLeaves);
router.get("/leave/pending-count", approvers, leaves.pendingCount);
router.put("/leave/:id/decide", approvers, leaves.decideLeave);
router.put("/leave/:id/cancel", protect, leaves.cancelLeave);
// Department coverage, pending-leave impact and tasks exposed by approved leave.
router.get("/coverage", approvers, coverage.getCoverage);

// ---------- Payroll ----------
router.post("/payroll/generate", admins, payroll.generatePayroll);
router.get("/payroll/preview", admins, payroll.previewPayroll);
router.get("/payroll", admins, payroll.listPayroll);
router.get("/payroll/periods", admins, payroll.listPeriods);
router.get("/payroll/me", protect, payroll.myPayrolls);
// Per-employee manual lines saved against a period BEFORE it is generated.
router.put("/payroll/adjustments", admins, payroll.saveAdjustments);
// Pay slips are private salary documents; the controller checks ownership.
router.get("/payroll/:id/payslip", protect, payroll.downloadPayslip);
router.delete("/payroll/period/:period", admins, payroll.deletePeriod);

// ---------- Notifications / Admin ----------
router.get("/notifications", protect, admin.myNotifications);
router.put("/notifications/read-leave-queue", protect, admin.markLeaveQueueRead);
router.put("/notifications/:id/read", protect, admin.markRead);
router.put("/notifications/read-all", protect, admin.markAllRead());
router.get("/admin/stats", protect, admin.adminStats);
// Payroll history + project timeline for the role dashboards (scope by role)
router.get("/reports/analytics", protect, analytics.dashboardAnalytics);
router.get("/admin/audit-logs", adminOnly, admin.listAuditLogs);
// Email bodies contain password-reset links and temporary passwords, so only
// the super admin may read the outbox (a super admin can already reset any
// account). HR must not be able to read administrator reset links.
router.get("/admin/emails", adminOnly, requireSuperAdmin, admin.listEmails);
router.get("/admin/users", adminOnly, admin.listUsers);
// Administrator accounts are separate from staff accounts and visible only to
// the single super admin.
router.get("/admin/admins", adminOnly, requireSuperAdmin, admin.listAdmins);
router.post("/admin/admins", adminOnly, requireSuperAdmin, admin.createAdmin);
router.put("/admin/admins/:id/super", adminOnly, requireSuperAdmin, admin.transferSuperAdmin);
router.put("/admin/users/:id/toggle", adminOnly, admin.toggleUserActive);
router.put("/admin/users/:id/role", adminOnly, admin.changeUserRole);
// Issues a new one-time temporary password for a staff account.
router.put("/admin/users/:id/password", adminOnly, admin.resetUserPassword);
router.delete("/admin/users/:id", adminOnly, admin.deleteUser);

// ---------- Organization master data (Admin) ----------
// Everyone signed in can read the lists (forms/filters); only admin mutates.
router.get("/departments", protect, org.listDepartments);
router.post("/departments", adminOnly, org.createDepartment);
router.put("/departments/:id", adminOnly, org.updateDepartment);
router.delete("/departments/:id", adminOnly, org.deleteDepartment);
router.get("/designations", protect, org.listDesignations);
router.post("/designations", adminOnly, org.createDesignation);
router.put("/designations/:id", adminOnly, org.updateDesignation);
router.delete("/designations/:id", adminOnly, org.deleteDesignation);
router.get("/organization/managers", adminOnly, org.listManagers);

// ---------- Working hours policy ----------
// GET: readable by any authenticated user (display on Working Time tab).
// PUT: HR maintains the single policy that drives attendance, leave, coverage
// and payroll deductions (admin keeps it too).
router.get("/working-hours", protect, wh.getWorkingHours);
router.put("/working-hours", admins, wh.updateWorkingHours);

// ---------- Work assignments ----------
router.post("/tasks", taskAssigners, tasks.createTask);
router.get("/tasks", taskAssigners, tasks.myAssignments);
router.get("/tasks/mine", protect, tasks.myTasks);
router.get("/tasks/employees", taskAssigners, tasks.assignableUsers);
router.get("/tasks/recommendations", taskAssigners, tasks.recommendAssignees);
router.put("/tasks/:id/status", protect, tasks.updateStatus);
router.get("/tasks/:id", protect, tasks.getTask);
router.get("/tasks/:id/updates", protect, tasks.getTaskUpdates);
router.delete("/tasks/:id", adminOnly, tasks.deleteTask);

// ---------- Chat (Socket.io push, REST as the source of truth) ----------
router.get("/chat/unread", protect, chat.unreadSummary);
router.get("/chat/contacts", protect, chat.getContacts);
router.get("/chat/:conversationId/messages", protect, chat.getMessages);
router.post("/chat/:conversationId/messages", protect, chat.sendMessage);

// ---------- Progress reports ----------
router.post("/progress/generate", protect, progress.generateReport);
router.get("/progress/mine", protect, progress.myReports);
router.get("/progress/team", approvers, progress.teamList);
router.get("/progress/employee/:employeeId", approvers, progress.employeeReports);
router.post("/progress/:id/share", approvers, progress.shareReport);

// ---------- Complaints / grievances ----------
router.post("/complaints", protect, complaints.submitComplaint);
router.get("/complaints", protect, complaints.listComplaints);
router.get("/complaints/me", protect, complaints.myComplaints);
router.put("/complaints/:id", protect, complaints.updateComplaint);

// ---------- Appraisal requests (based on progress reports) ----------
router.post("/appraisals", protect, appraisals.submitAppraisal);
router.get("/appraisals", protect, appraisals.listAppraisals);
router.get("/appraisals/me", protect, appraisals.myAppraisals);
router.put("/appraisals/:id", protect, appraisals.updateAppraisal);

// ---------- Teams (manager portal) ----------
// Creation is limited to manager/admin/hr in the controller; anyone signed in
// can list (scoped) or see their own memberships.
router.post("/teams", protect, teams.createTeam);
router.get("/teams", protect, teams.listTeams);
router.get("/teams/mine", protect, teams.myTeams);
router.put("/teams/:id", protect, teams.updateTeam);
router.delete("/teams/:id", protect, teams.deleteTeam);

// ---------- Recruitment pipeline (HR operation, admin can oversee) ----------
router.get("/recruitment/candidates", admins, recruitment.listCandidates);
router.post("/recruitment/candidates", admins, recruitment.createCandidate);
router.put("/recruitment/candidates/:id", admins, recruitment.updateCandidate);
router.post("/recruitment/candidates/:id/hire", admins, recruitment.hireCandidate);
router.delete("/recruitment/candidates/:id", admins, recruitment.deleteCandidate);

// Static serving for uploads is mounted (behind `protect`) in index.js. Pay
// slips are not in this folder any more; see payroll.downloadPayslip.

export default router;
