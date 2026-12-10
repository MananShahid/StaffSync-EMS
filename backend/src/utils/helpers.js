import User from "../models/User.js";
import Employee from "../models/Employee.js";
import Designation from "../models/Designation.js";
import Notification from "../models/Notification.js";
import Email from "../models/Email.js";
import { sendMail } from "../config/mailer.js";
import { emitToUser, emitToUsers } from "../realtime.js";

const emailTemplates = {
  leaveRequested: (e, l) => ({
    subject: `New leave request from ${e.fullName}`,
    html: `<p>Dear ${l.approverName || "Manager"},</p>\n      <p><b>${e.fullName}</b> (${e.employeeCode}) has requested <b>${l.days} day(s)</b> of <b>${l.type}</b> leave\n      from <b>${l.fromDate}</b> to <b>${l.toDate}</b>.</p>\n      <p><b>Reason:</b> ${l.reason}</p>\n      <p>Please review it in the StaffSync dashboard.</p>`,
  }),
  leaveReminder: (e, l) => ({
    subject: `Leave request needs attention — ${e.fullName}`,
    html: `<p>Dear HR,</p>\n      <p><b>${e.fullName}</b> (${e.employeeCode}) has a <b>${l.type}</b> leave request\n      starting <b>${l.fromDate}</b> (${l.days} day(s)).</p>\n      <p><b>Reason:</b> ${l.reason}</p>\n      <p>Please review it before the leave start date.</p>`,
  }),
  leaveManagerApproved: (e, l) => ({
    subject: `Your manager approved your leave — final approval pending`,
    html: `<p>Dear ${e.fullName},</p>\n      <p>Your manager approved your <b>${l.type}</b> leave request (<b>${l.days} day(s)</b>, ${l.fromDate} → ${l.toDate}).</p>\n      <p>The request now goes to HR or an administrator for the <b>final approval</b>. You will be notified when they decide.</p>`,
  }),
  leaveFinalPending: (e, l) => ({
    subject: `Final approval needed — ${e.fullName}'s leave was approved by their manager`,
    html: `<p>Dear HR/Admin,</p>\n      <p><b>${e.fullName}</b> (${e.employeeCode}) requested <b>${l.days} day(s)</b> of <b>${l.type}</b> leave\n      (${l.fromDate} → ${l.toDate}).</p>\n      <p><b>${l.managerName || "The reporting manager"}</b> has approved it. The final decision is yours.</p>\n      <p><b>Reason:</b> ${l.reason}</p>`,
  }),
  leaveApproved: (e, l, extra) => ({
    subject: `Your leave request has been approved`,
    html: `<p>Dear ${e.fullName},</p>\n      <p>Your <b>${l.type}</b> leave request (<b>${l.days} day(s)</b>, ${l.fromDate} → ${l.toDate}) has been <b style="color:green">approved</b>.</p>\n      ${l.decisionNote ? `<p><i>Note from approver: ${l.decisionNote}</i></p>` : ""}\n      <p>Remaining balance: ${extra?.remainingBalance ?? "—"} day(s).</p>`,
  }),
  leaveRejected: (e, l) => ({
    subject: `Your leave request was not approved`,
    html: `<p>Dear ${e.fullName},</p>\n      <p>Unfortunately your <b>${l.type}</b> leave request (${l.fromDate} → ${l.toDate}) was <b style="color:#c0392b">rejected</b>.</p>\n      ${l.decisionNote ? `<p><i>Note from approver: ${l.decisionNote}</i></p>` : ""}`,
  }),
  payrollGenerated: (e, p) => ({
    subject: `Your pay slip for ${p.period} is ready`,
    html: `<p>Dear ${e.fullName},</p>\n      <p>Your pay slip for <b>${p.period}</b> has been generated.</p>\n      <p><b>Net Salary: ${p.netSalary.toLocaleString()} PKR</b></p>\n      <p>You can download the PDF from your StaffSync dashboard.</p>`,
  }),
  announcement: (e, a) => ({
    subject: a.title,
    html: `<p>Dear ${e.fullName || "Employee"},</p><p>${a.body}</p><p>— StaffSync Team</p>`,
  }),
  passwordReset: (u, tempPassword) => ({
    subject: `Your StaffSync password was reset`,
    html: `<p>Hi ${u.name},</p>\n      <p>An administrator reset the password for your StaffSync account (<b>${u.email}</b>).</p>\n      <p><b>Temporary password:</b> ${tempPassword}</p>\n      <p>Sign in with this temporary password. You will be asked to set a new password straight away, and the rest of the workspace stays locked until you do.</p>\n      <p>Any devices already signed in to this account have been signed out.</p>`,
  }),
  welcome: (u, tempPassword) => ({
    subject: `Welcome to StaffSync — your account is ready`,
    html: `<p>Hi ${u.name},</p>\n      <p>Your StaffSync account has been created.</p>\n      <p><b>Email:</b> ${u.email}<br/><b>Temporary password:</b> ${tempPassword}</p>\n      <p>Sign in with this temporary password. You will be asked to set your own password straight away, and the rest of the workspace stays locked until you do.</p>`,
  }),
};

export const sendEmail = async (kind, to, ...args) => {
  const tpl = emailTemplates[kind];
  if (!tpl) return;
  const { subject, html } = tpl(...args);
  let status = "captured";
  let provider = "outbox";
  let error = null;
  try {
    const result = await sendMail({ to, subject, html });
    if (result.delivered) {
      status = "sent";
      provider = "smtp";
    }
  } catch (err) {
    status = "failed";
    error = err.message;
  }
  await Email.create({ to, subject, body: html, status, provider, error });
};

export const notify = async (userId, title, body, type = "system", link = null) => {
  if (!userId) return;
  await Notification.create({ recipient: userId, title, body, type, link });
  // Pushed over the user's Socket.io channel so the bell updates immediately.
  emitToUser(userId, "notification", { title, body, type, link });
};

export const notifyMany = async (userIds, title, body, type = "system", link = null) => {
  if (!userIds?.length) return;
  const docs = userIds.map((recipient) => ({ recipient, title, body, type, link }));
  await Notification.insertMany(docs);
  emitToUsers(userIds, "notification", { title, body, type, link });
};

// Send a 500 reply for a caught error. One place, so every catch block
// answers with the same status and the same JSON field.
export const fail = (res, err) => res.status(500).json({ message: err.message });

export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Employee records store the designation title as text, so validate the pair
// against the admin-managed catalogue before creating or updating a record.
export const validateEmployeeDesignation = async (designationTitle, departmentName) => {
  const title = String(designationTitle || "").trim();
  const department = String(departmentName || "").trim();
  if (!title) return { error: "Designation is required" };
  if (!department) return { error: "Department is required" };

  const designation = await Designation.findOne({
    title: new RegExp(`^${escapeRegex(title)}$`, "i"),
  });
  if (!designation) return { error: "Select a designation from the list" };
  if (!designation.isActive)
    return { error: `"${designation.title}" is inactive; select an active designation` };
  if (String(designation.department || "").toLowerCase() !== department.toLowerCase())
    return {
      error: `"${designation.title}" does not belong to the ${department} department`,
    };

  return { designation };
};

// Create a User + Employee pair (used by admin employee management and seeding)
export const createEmployeeWithAccount = async (payload, tempPassword) => {
  const user = await User.create({
    name: payload.fullName,
    email: payload.email,
    passwordHash: tempPassword,
    role: payload.role || "employee",
    // Every account starts on a generated password, so its owner picks the
    // next one before the workspace opens up.
    mustChangePassword: true,
  });

  let reportingManager = null;
  if (payload.reportingManagerCode) {
    const mgr = await Employee.findOne({ employeeCode: payload.reportingManagerCode });
    reportingManager = mgr?._id || null;
  }

  const employee = await Employee.create({
    employeeCode: payload.employeeCode,
    user: user._id,
    fullName: payload.fullName,
    dateOfBirth: payload.dateOfBirth,
    gender: payload.gender,
    phone: payload.phone,
    address: payload.address,
    department: payload.department,
    designation: payload.designation,
    skills: Array.isArray(payload.skills) ? payload.skills : [],
    joiningDate: payload.joiningDate || new Date(),
    employmentType: payload.employmentType || "full-time",
    baseSalary: payload.baseSalary,
    emergencyContact: payload.emergencyContact || {},
    reportingManager,
  });

  user.employee = employee._id;
  await user.save();

  // Opening balance for the current year, from the configured leave policy.
  const { getBalance } = await import("./leaveBalances.js");
  await getBalance(employee._id);
  await sendEmail("welcome", payload.email, user, tempPassword);
  return { user, employee };
};

export const logAudit = async (req, action, target = null, details = null) => {
  const AuditLog = (await import("../models/AuditLog.js")).default;
  await AuditLog.create({
    actor: req?.user?._id,
    actorName: req?.user?.name || "system",
    action,
    target,
    details,
    ip: req?.ip,
  });
};
