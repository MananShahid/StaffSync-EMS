import mongoose from "mongoose";
import User from "../models/User.js";
import Employee from "../models/Employee.js";
import Asset from "../models/Asset.js";
import { nextAssetTag } from "./assets.js";
import Department from "../models/Department.js";
import Designation from "../models/Designation.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import Payroll from "../models/Payroll.js";
import Team from "../models/Team.js";
import Candidate from "../models/Candidate.js";
import WfhRequest from "../models/WfhRequest.js";
import { computePayroll } from "./payroll.js";
import { generatePayslipPDF } from "./payslip.js";
import { sendEmail, notify } from "./helpers.js";

const PEOPLE = [
  { code: "EMP-001", name: "Ali Raza", email: "ali@ems.com", dept: "Engineering", desig: "Senior Software Engineer", salary: 180000, phone: "0300-1112233" },
  { code: "EMP-002", name: "Fatima Khan", email: "hr@ems.com", dept: "HR", desig: "HR Executive", salary: 120000, phone: "0301-2223344", role: "hr" },
  { code: "EMP-003", name: "Ahmed Hassan", email: "ahmed@ems.com", dept: "Finance", desig: "Accounts Officer", salary: 110000, phone: "0302-3334455" },
  { code: "EMP-004", name: "Zainab Malik", email: "zainab@ems.com", dept: "Marketing", desig: "Content Strategist", salary: 100000, phone: "0303-4445566" },
  { code: "EMP-005", name: "Bilal Ahmed", email: "bilal@ems.com", dept: "Engineering", desig: "QA Engineer", salary: 130000, phone: "0304-5556677" },
  { code: "EMP-006", name: "Sana Tariq", email: "sana@ems.com", dept: "Operations", desig: "Operations Coordinator", salary: 95000, phone: "0305-6667788" },
  { code: "EMP-007", name: "Usman Ghani", email: "usman@ems.com", dept: "Sales", desig: "Sales Executive", salary: 90000, phone: "0306-7778899" },
  { code: "EMP-008", name: "Hira Shah", email: "hira@ems.com", dept: "Engineering", desig: "Frontend Developer", salary: 140000, phone: "0307-8889900" },
  { code: "EMP-009", name: "Hamza Sheikh", email: "manager@ems.com", dept: "Finance", desig: "Finance Manager", salary: 200000, phone: "0308-9990011", role: "manager" },
  { code: "EMP-010", name: "Ayesha Siddiqui", email: "ayesha@ems.com", dept: "HR", desig: "Recruiter", salary: 85000, phone: "0309-0001122" },
];

const DEMO_PASSWORDS = { admin: "Admin@123", hr: "Hr@123456", manager: "Manager@123", employee: "Employee@123" };

// Demo skills drive the task-assignment recommendations. Admins/HR can edit
// each employee's comma-separated skill list from the employee form.
const SKILLS_BY_DESIGNATION = {
  "Senior Software Engineer": ["JavaScript", "Node.js", "System Design", "MongoDB"],
  "HR Executive": ["Recruitment", "Employee Relations", "HRIS"],
  "Accounts Officer": ["Accounting", "Excel", "Payroll"],
  "Content Strategist": ["Content Writing", "SEO", "Social Media"],
  "QA Engineer": ["Testing", "Automation", "Selenium"],
  "Operations Coordinator": ["Operations", "Logistics", "Excel"],
  "Sales Executive": ["Sales", "Negotiation", "CRM"],
  "Frontend Developer": ["React", "JavaScript", "CSS", "UI/UX"],
  "Finance Manager": ["Finance", "Budgeting", "Payroll", "Leadership"],
  "Recruiter": ["Recruitment", "Interviewing", "HRIS"],
  "System Administrator": ["Linux", "Networking", "Security"],
  "Operations Manager": ["Operations", "Leadership", "Planning"],
  "Staff Member": ["Communication"],
};

// Staff accounts are created outside the PEOPLE roster, but Profile, Progress
// Reports and attendance all read from an Employee record. This backfills any
// non-admin User that has no `employee` link. Idempotent — safe on every boot.
// Admin is an executive account, not an employee, so it deliberately gets no
// Employee record: admins must not inflate headcount, payroll or attendance.
// NOTE: `department` is a strict enum on the Employee schema.
const STAFF_DEFAULTS = {
  hr: { dept: "HR", desig: "HR Executive", salary: 120000, phone: "0301-0000001" },
  manager: { dept: "Operations", desig: "Operations Manager", salary: 180000, phone: "0301-0000002" },
  employee: { dept: "Operations", desig: "Staff Member", salary: 60000, phone: "0301-0000003" },
};

// Best-effort category for assets that only existed inline on an employee.
const assetCategory = (name = "") => {
  if (/iphone|phone|mobile|pixel|galaxy/i.test(name)) return "Phone";
  if (/macbook|latitude|laptop|thinkpad|notebook/i.test(name)) return "Laptop";
  if (/monitor|display|screen/i.test(name)) return "Monitor";
  if (/chair|desk|table|furniture/i.test(name)) return "Furniture";
  if (/car|vehicle|bike|motorcycle/i.test(name)) return "Vehicle";
  return "Other";
};

// Older databases stored assets inline on Employee and kept the current holder
// on Asset. Move both into the Asset assignment timeline, then remove the old
// fields so the timeline is the only assignment store. Safe to run every boot.
export const ensureAssetCatalog = async () => {
  const employees = await Employee.collection.find({ assets: { $exists: true } }).toArray();
  const legacyAssets = await Asset.collection.find({ assignedTo: { $exists: true } }).toArray();
  if (!employees.length && !legacyAssets.length) return 0;

  let created = 0;
  for (const employee of employees) {
    for (const item of employee.assets || []) {
      if (!item?.name) continue;

      let asset = null;
      if (item.assetId && /^[a-f0-9]{24}$/i.test(String(item.assetId))) {
        asset = await Asset.findById(item.assetId);
      }
      if (!asset) {
        asset = await Asset.collection.findOne({
          name: item.name,
          serial: item.serial || "",
          $or: [
            { assignments: { $elemMatch: { employee: employee._id, returnedAt: null } } },
            { assignedTo: employee._id },
          ],
        });
      }

      if (!asset) {
        await Asset.create({
          assetTag: await nextAssetTag(),
          name: item.name,
          category: assetCategory(item.name),
          serial: item.serial || "",
          status: "assigned",
          assignments: [
            { employee: employee._id, assignedAt: item.assignedAt || new Date() },
          ],
          notes: "Migrated from legacy employee record",
        });
        created += 1;
      }
    }
  }

  if (employees.length) {
    await Employee.collection.updateMany(
      { _id: { $in: employees.map((employee) => employee._id) } },
      { $unset: { assets: "" } }
    );
  }

  for (const asset of legacyAssets) {
    const assignments = Array.isArray(asset.assignments) ? asset.assignments : [];
    const hasOpen = assignments.some((entry) => !entry.returnedAt);
    const set = {};
    let assignmentsChanged = false;

    if (asset.assignedTo && !hasOpen) {
      const entry = {
        _id: new mongoose.Types.ObjectId(),
        employee: asset.assignedTo,
        assignedAt: asset.assignedAt || asset.updatedAt || asset.createdAt || new Date(),
        returnedAt: null,
      };
      if (asset.assignedBy) entry.assignedBy = asset.assignedBy;
      assignments.push(entry);
      assignmentsChanged = true;
    }
    if (assignmentsChanged) set.assignments = assignments;
    if (asset.assignedTo || hasOpen) set.status = "assigned";
    else if (asset.status === "assigned") set.status = "available";

    const update = { $unset: { assignedTo: "", assignedAt: "", assignedBy: "" } };
    if (Object.keys(set).length) update.$set = set;
    await Asset.collection.updateOne({ _id: asset._id }, update);
  }

  const notes = [];
  if (employees.length) notes.push(`${employees.length} employee record(s)`);
  if (legacyAssets.length) notes.push(`${legacyAssets.length} asset record(s)`);
  console.log(`[SEED] Migrated legacy asset data from ${notes.join(" and ")}${created ? ` (${created} new inventory item(s))` : ""}`);
  return created;
};

// Older demo databases may already have an admin account without the new
// super-admin flag. Promote the first admin once; if duplicate flags somehow
// exist, keep the oldest and clear the rest so the unique index can hold.
export const ensureSuperAdmin = async () => {
  const admins = await User.find({ role: "admin" }).sort({ createdAt: 1 });
  if (!admins.length) return 0;

  const supers = admins.filter((admin) => admin.isSuperAdmin);
  if (!supers.length) {
    admins[0].isSuperAdmin = true;
    await admins[0].save();
    console.log(`[SEED] ${admins[0].email} is the super admin`);
    return 1;
  }

  for (const extra of supers.slice(1)) {
    extra.isSuperAdmin = false;
    await extra.save();
  }
  return 0;
};

export const ensureStaffEmployees = async () => {
  const orphans = await User.find({ employee: { $exists: false } });
  if (!orphans.length) return 0;

  const used = new Set(await Employee.distinct("employeeCode"));
  let next = 1;
  const nextCode = () => {
    let code;
    do { code = `EMP-${String(next++).padStart(3, "0")}`; } while (used.has(code));
    used.add(code);
    return code;
  };

  let created = 0;
  for (const user of orphans) {
    if (user.role === "admin") continue;
    const d = STAFF_DEFAULTS[user.role] || STAFF_DEFAULTS.employee;
    const employee = await Employee.create({
      employeeCode: nextCode(),
      user: user._id,
      fullName: user.name,
      gender: /Fatima|Zainab|Sana|Hira|Ayesha|Sarah/.test(user.name) ? "female" : "male",
      phone: d.phone,
      address: "Head Office, Lahore",
      department: d.dept,
      designation: d.desig,
      skills: SKILLS_BY_DESIGNATION[d.desig] || [],
      joiningDate: new Date("2023-01-02"),
      baseSalary: d.salary,
      emergencyContact: { name: "Family Contact", relationship: "Parent", phone: "03xx-xxxxxxx" },
    });
    user.employee = employee._id;
    await user.save();
    created++;
    console.log(`[SEED] Linked employee record ${employee.employeeCode} to ${user.email}`);
  }
  return created;
};

export const seedIfEmpty = async () => {
  // Use an actual existence query rather than Mongo's collection estimate:
  // a bulk-restored database can have documents while its cached estimate is
  // still zero, which previously caused a duplicate-key crash during seeding.
  const existingUser = await User.exists({});
  if (existingUser) return console.log("[SEED] Database already has data — skipping seed");

  console.log("[SEED] Empty database → creating demo data (this takes ~10 seconds)...");
  const started = Date.now();

  // ---- Admin account ----
  const admin = await User.create({
    name: "Sarah Ahmed",
    email: "admin@ems.com",
    passwordHash: DEMO_PASSWORDS.admin,
    role: "admin",
    isSuperAdmin: true,
    tourCompleted: true, // demo account — only newly created hires get the tour
  });

  // ---- Employees + accounts ----
  const employees = [];
  for (const p of PEOPLE) {
    const user = await User.create({
      name: p.name,
      email: p.email,
      passwordHash: DEMO_PASSWORDS[p.role || "employee"],
      role: p.role || "employee",
      tourCompleted: true, // seeded staff are not new hires
    });

    const employee = await Employee.create({
      employeeCode: p.code,
      user: user._id,
      fullName: p.name,
      dateOfBirth: new Date(1990 + (parseInt(p.code.slice(-1)) % 8), (parseInt(p.code.slice(-1)) * 3) % 12, 12),
      gender: /Fatima|Zainab|Sana|Hira|Ayesha/.test(p.name) ? "female" : "male",
      phone: p.phone,
      address: "Gulberg III, Lahore",
      department: p.dept,
      designation: p.desig,
      skills: SKILLS_BY_DESIGNATION[p.desig] || [],
      joiningDate: new Date(2023 + (parseInt(p.code.slice(-1)) % 3), (parseInt(p.code.slice(-1)) * 2) % 12, 1),
      baseSalary: p.salary,
      emergencyContact: { name: "Family Contact", relationship: "Parent", phone: "03xx-xxxxxxx" },
    });

    // Demo inventory is written directly to Asset — never to the employee record.
    const assignedAt = new Date();
    const demoAssets = [
      { name: "Dell Latitude 5540", serial: `LT-${p.code}` },
      ...(parseInt(p.code.slice(-1)) % 3 === 0 ? [{ name: "iPhone 13 (Company)", serial: `IP-${p.code}` }] : []),
    ];
    for (const item of demoAssets) {
      await Asset.create({
        assetTag: await nextAssetTag(),
        name: item.name,
        category: assetCategory(item.name),
        serial: item.serial,
        status: "assigned",
        assignments: [{ employee: employee._id, assignedAt }],
      });
    }

    user.employee = employee._id;
    await user.save();
    await sendEmail("welcome", p.email, user, DEMO_PASSWORDS[p.role || "employee"]);
    employees.push({ ...p, userId: user._id, employeeId: employee._id, employee });
  }

  // ---- Attendance: last 185 days (feeds six months of payroll history) ----
  const attendanceDocs = [];
  for (let d = 185; d >= 1; d--) {
    const date = new Date();
    date.setDate(date.getDate() - d);
    const dow = date.getDay();
    const dateStr = date.toISOString().slice(0, 10);
    if (dow === 0 || dow === 6) continue; // weekends off

    for (const emp of employees) {
      const roll = Math.random();
      if (roll < 0.06) continue; // absent
      const late = roll > 0.86;
      const clockIn = new Date(date);
      clockIn.setHours(late ? 9 : 8, late ? 20 + Math.floor(Math.random() * 40) : 45 + Math.floor(Math.random() * 20), 0, 0);
      const workedMin = 480 + Math.floor(Math.random() * 150); // 8h - 10.5h
      const clockOut = new Date(clockIn.getTime() + workedMin * 60000);
      attendanceDocs.push({
        employee: emp.employeeId,
        date: dateStr,
        clockIn,
        clockOut,
        status: late ? "late" : "present",
        minutesWorked: workedMin,
        minutesLate: late ? Math.floor(Math.random() * 50) + 5 : 0,
        overtimeMinutes: Math.max(0, workedMin - 540),
      });
    }
  }
  await Attendance.insertMany(attendanceDocs);

  // ---- Leaves ----
  // Serialised from local date parts on purpose. toISOString() converts to UTC,
  // which rolls the date back a day during the first hours of the morning in
  // PKT — enough to push a "weekday" range onto a Sunday, where the business-day
  // count is 0 and Leave validation (min: 1) aborts the whole seed.
  const localISO = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const future = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return localISO(d);
  };
  const past = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return localISO(d);
  };

  // Business days between two YYYY-MM-DD strings, weekends excluded — mirrors
  // leaveController.countBusinessDays so `days` never disagrees with the range
  // (the leave-approval detail view shows both side by side).
  const bizDays = (from, to) => {
    let n = 0;
    const cur = new Date(from + "T00:00:00");
    const end = new Date(to + "T00:00:00");
    while (cur <= end) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) n++;
      cur.setDate(cur.getDate() + 1);
    }
    return n;
  };
  const addLeave = (data) => Leave.create({ ...data, days: bizDays(data.fromDate, data.toDate) });

  const [ali, zainab, bilal, hira] = employees;
  const ahmed = employees.find((e) => e.code === "EMP-003");

  await addLeave({ employee: ali.employeeId, type: "annual", fromDate: future(5), toDate: future(7), reason: "Family trip to northern areas", status: "pending" });
  await addLeave({ employee: zainab.employeeId, type: "casual", fromDate: future(2), toDate: future(2), reason: "Personal errand at bank", status: "pending" });
  await addLeave({ employee: bilal.employeeId, type: "sick", fromDate: past(12), toDate: past(12), reason: "Fever and flu", status: "approved", decidedAt: new Date(), decisionNote: "Get well soon!" });
  await addLeave({ employee: hira.employeeId, type: "annual", fromDate: past(20), toDate: past(18), reason: "Sister's wedding", status: "approved", decidedAt: new Date() });
  await addLeave({ employee: ali.employeeId, type: "casual", fromDate: past(30), toDate: past(30), reason: "DP office visit", status: "rejected", decidedAt: new Date(), decisionNote: "Month-end crunch, please reschedule" });
  // Ahmed reports to the Finance manager, so his request is routed to that
  // manager; the other pending requests go to HR (no reporting line assigned).
  await addLeave({ employee: ahmed.employeeId, type: "casual", fromDate: future(3), toDate: future(3), reason: "Family function out of city", status: "pending", route: "manager" });

  // ---- Leave balances (own collection, one row per employee per year) ----
  const LeaveBalance = (await import("../models/LeaveBalance.js")).default;
  const { loadPolicy } = await import("./policy.js");
  const leavePolicy = await loadPolicy();
  const balanceYear = new Date().getFullYear();
  for (const e of employees) {
    await LeaveBalance.updateOne(
      { employee: e.employeeId, year: balanceYear },
      {
        $setOnInsert: {
          annual: leavePolicy.annualLeaveDays,
          sick: leavePolicy.sickLeaveDays,
          casual: leavePolicy.casualLeaveDays,
          unpaid: 0,
        },
      },
      { upsert: true }
    );
  }
  // Reflect approved leaves in balances
  await LeaveBalance.updateOne(
    { employee: bilal.employeeId, year: balanceYear },
    { $inc: { sick: -1 } }
  );
  await LeaveBalance.updateOne(
    { employee: hira.employeeId, year: balanceYear },
    { $inc: { annual: -3 } }
  );

  // ---- Manager team structure (after helpers exist) ----
  const hamza = employees.find((e) => e.code === "EMP-009"); // Finance Manager
  for (const code of ["EMP-003", "EMP-006", "EMP-007"]) {
    const member = employees.find((e) => e.code === code);
    await Employee.findByIdAndUpdate(member.employeeId, { reportingManager: hamza.employeeId });
  }

  // ---- Work assignments: a spread of finished and in-flight work, so the
  // project timeline on the dashboards has real history to draw ----
  const Task = (await import("../models/Task.js")).default;
  const byCode = (code) => employees.find((e) => e.code === code);
  const fatima = byCode("EMP-002");
  const aliEmp = byCode("EMP-001");
  const zainabEmp = byCode("EMP-004");
  const bilalEmp = byCode("EMP-005");
  const sana = byCode("EMP-006");
  const usman = byCode("EMP-007");
  const hiraEmp = byCode("EMP-008");
  const ayesha = byCode("EMP-010");
  const dayOffset = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
  };

  const taskSpecs = [
    { title: "Reconcile September vendor invoices", to: ahmed.userId, by: hamza.userId, priority: "high", status: "in-progress", progress: 55, start: -12, due: 4 },
    { title: "Q3 payroll audit pack", to: sana.userId, by: hamza.userId, priority: "urgent", status: "review", progress: 100, start: -25, due: 2 },
    { title: "Vendor onboarding checklist", to: usman.userId, by: hamza.userId, priority: "medium", status: "completed", progress: 100, start: -48, due: -18, done: -20 },
    { title: "Onboarding kit for new hires", to: ayesha.userId, by: fatima.userId, priority: "medium", status: "completed", progress: 100, start: -70, due: -40, done: -42 },
    { title: "Attendance compliance report", to: hiraEmp.userId, by: fatima.userId, priority: "high", status: "in-progress", progress: 40, start: -8, due: 9 },
    { title: "Employee directory search rebuild", to: aliEmp.userId, by: admin._id, priority: "high", status: "todo", progress: 0, start: -3, due: 16 },
    { title: "Careers page content refresh", to: zainabEmp.userId, by: fatima.userId, priority: "low", status: "in-progress", progress: 70, start: -20, due: 6 },
    { title: "Regression pass before release", to: bilalEmp.userId, by: admin._id, priority: "medium", status: "todo", progress: 0, start: -1, due: 21 },
  ];

  for (const spec of taskSpecs) {
    const created = dayOffset(spec.start);
    const task = await Task.create({
      title: spec.title,
      assignedTo: spec.to,
      assignedBy: spec.by,
      priority: spec.priority,
      status: spec.status,
      progress: spec.progress ?? 0,
      dueDate: dayOffset(spec.due),
      completedAt: spec.done ? dayOffset(spec.done) : undefined,
    });
    // Back-date the record: mongoose always stamps createdAt "now", and the
    // timeline is meaningless if every task appears to start on seeding day.
    await Task.collection.updateOne({ _id: task._id }, { $set: { createdAt: created, updatedAt: created } });
  }

  // ---- Payroll history: six months, computed from the seeded attendance ----
  const periodOf = (back) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - back);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const period = periodOf(1); // most recent month — used by the notifications below

  for (let back = 6; back >= 1; back -= 1) {
    const month = periodOf(back);

    for (const emp of employees) {
      const records = attendanceDocs.filter((a) => String(a.employee) === String(emp.employeeId) && a.date.startsWith(month));
      const presentDays = records.length;
      const overtimeMinutes = records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0);
      const overtimeHours = +(overtimeMinutes / 60).toFixed(1);
      const lateCount = records.filter((r) => r.status === "late").length;

      const calc = computePayroll({ baseSalary: emp.salary, overtimeHours, unpaidLeaveDays: 0, lateCount });
      const payroll = await Payroll.create({
        employee: emp.employeeId,
        period: month,
        baseSalary: emp.salary,
        components: calc.components,
        grossSalary: calc.grossSalary,
        totalDeductions: calc.totalDeductions,
        netSalary: calc.netSalary,
        presentDays,
        overtimeHours,
        generatedBy: admin._id,
      });
      const { fileName } = await generatePayslipPDF({ employee: emp.employee, payroll });
      payroll.pdfFile = fileName;
      payroll.pdfUrl = `/api/payroll/${payroll._id}/payslip`;
      await payroll.save();
    }
  }

  // ---- Notifications ----
  await notify(admin._id, "Welcome to StaffSync 👋", "Your admin dashboard is ready. Explore employees, attendance, leave, payroll and analytics.", "system", "/app");
  for (const emp of employees.slice(0, 4)) {
    await notify(emp.userId, "Pay slip ready 💰", `Your pay slip for ${period} has been generated`, "payroll", "/app/my-payslips");
  }

  console.log(`[SEED] Done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log("[SEED] ── DEMO LOGINS ────────────────────────────");
  console.log("[SEED]  Admin:    admin@ems.com    / Admin@123");
  console.log("[SEED]  HR:       hr@ems.com       / Hr@123456");
  console.log("[SEED]  Manager:  manager@ems.com  / Manager@123");
  console.log("[SEED]  Employee: ali@ems.com      / Employee@123");
  console.log("[SEED] ─────────────────────────────────────────");
}

// ---------- Demo content for screens that were empty on older databases ----------
// Insert-only. A collection that already holds rows is left alone, and the
// approval queues only get demo rows when nothing is waiting. Nothing is ever
// deleted or overwritten, so a real database keeps its own data.
const dateKeyLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const workingDayAfter = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return dateKeyLocal(d);
};

const businessDayCount = (from, to) => {
  let n = 0;
  const cur = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) n += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return n;
};

export const ensureDemoContent = async () => {
  const staff = await Employee.find()
    .sort({ employeeCode: 1 })
    .select("_id employeeCode fullName department");
  if (!staff.length) return 0;

  const admin = await User.findOne({ role: "admin" }).select("_id");
  const byCode = (code) => staff.find((s) => s.employeeCode === code);
  const created = [];

  // ---- Teams: one led by the Finance manager, one led by a senior engineer ----
  if ((await Team.countDocuments()) === 0 && admin) {
    const specs = [
      {
        name: "Finance Operations",
        description: "Monthly close, vendor payments and payroll checks",
        lead: byCode("EMP-009") || staff[0],
        members: ["EMP-003", "EMP-006", "EMP-007"],
      },
      {
        name: "Engineering Guild",
        description: "Platform work, code review and release readiness",
        lead: byCode("EMP-001") || staff[staff.length - 1],
        members: ["EMP-005", "EMP-008"],
      },
    ];
    for (const spec of specs) {
      const memberIds = [
        spec.lead._id,
        ...spec.members.map(byCode).filter(Boolean).map((m) => m._id),
      ].filter((id, i, all) => all.findIndex((x) => String(x) === String(id)) === i);
      await Team.create({
        name: spec.name,
        description: spec.description,
        lead: spec.lead._id,
        members: memberIds,
        createdBy: admin._id,
      });
    }
    created.push("2 teams");
  }

  // ---- Recruitment pipeline ----
  if ((await Candidate.countDocuments()) === 0) {
    const specs = [
      { fullName: "Nida Farooq", email: "nida.farooq@example.com", position: "Senior Software Engineer", department: "Engineering", source: "LinkedIn", expectedSalary: 190000, stage: "interview", notes: "Second interview scheduled" },
      { fullName: "Omar Javed", email: "omar.javed@example.com", position: "Sales Executive", department: "Sales", source: "Referral", expectedSalary: 95000, stage: "screening" },
      { fullName: "Rabia Noor", email: "rabia.noor@example.com", position: "Content Strategist", department: "Marketing", source: "Careers page", expectedSalary: 105000, stage: "applied" },
      { fullName: "Hassan Raza", email: "hassan.raza@example.com", position: "Recruiter", department: "HR", source: "Agency", expectedSalary: 90000, stage: "offer", notes: "Offer sent, awaiting reply" },
    ];
    for (const spec of specs) await Candidate.create({ ...spec, createdBy: admin?._id });
    created.push(`${specs.length} candidates`);
  }

  // ---- Leave approvals: pending requests dated in the future ----
  const today = dateKeyLocal();
  if ((await Leave.countDocuments({ status: "pending", fromDate: { $gte: today } })) === 0) {
    const requests = [
      { employee: byCode("EMP-004") || staff[0], type: "annual", from: workingDayAfter(3), reason: "Family wedding out of town" },
      { employee: byCode("EMP-008") || staff[staff.length - 1], type: "casual", from: workingDayAfter(7), reason: "Apartment handover appointment" },
    ].filter((r) => r.employee);
    for (const r of requests) {
      await Leave.create({
        employee: r.employee._id,
        type: r.type,
        fromDate: r.from,
        toDate: r.from,
        days: businessDayCount(r.from, r.from),
        reason: r.reason,
        status: "pending",
      });
    }
    if (requests.length) created.push(`${requests.length} pending leave requests`);
  }

  // ---- WFH approvals: pending requests ----
  if ((await WfhRequest.countDocuments({ status: "pending" })) === 0) {
    const managerUser = await User.findOne({ role: "manager" }).select("_id");
    const requests = [
      {
        employee: byCode("EMP-005") || staff[0],
        date: workingDayAfter(2),
        reason: "Home internet installation — technician visit window",
        managerApproval: managerUser ? { status: "pending", manager: managerUser._id } : { status: "not_required" },
      },
      {
        employee: byCode("EMP-007") || staff[staff.length - 1],
        date: workingDayAfter(4),
        reason: "Quiet day for the quarterly pipeline review",
        managerApproval: managerUser ? { status: "pending", manager: managerUser._id } : { status: "not_required" },
      },
    ].filter((r) => r.employee);
    for (const r of requests) {
      await WfhRequest.create({
        employee: r.employee._id,
        date: r.date,
        reason: r.reason,
        managerApproval: r.managerApproval,
      });
    }
    if (requests.length) created.push(`${requests.length} pending WFH requests`);
  }

  if (created.length) console.log(`[SEED] Added demo data: ${created.join(", ")}`);
  return created.length;
};

// Department/designation master data is backfilled on every boot from whatever
// employees already exist, so older demo databases get the Admin module too.
const DEFAULT_DEPARTMENTS = ["Engineering", "HR", "Finance", "Marketing", "Operations", "Sales"];

export const ensureOrgMasters = async () => {
  const existingDepts = await Department.find().select("name");
  if (!existingDepts.length) {
    const names = new Set([...DEFAULT_DEPARTMENTS, ...(await Employee.distinct("department"))]);
    for (const name of names) {
      if (name) await Department.create({ name });
    }
    console.log(`[SEED] Created ${names.size} department records`);
  }

  // Departments no longer own a manager — assignment lives on
  // Employee.reportingManager. Clear values left behind by older demo databases
  // (native driver: the path is gone from the schema, so Mongoose would strip it).
  const retiredManager = await Department.collection.updateMany(
    { manager: { $exists: true } },
    { $unset: { manager: "" } }
  );
  if (retiredManager.modifiedCount) {
    console.log(`[SEED] Cleared department manager on ${retiredManager.modifiedCount} departments`);
  }

  // Older department records predate the coverage floor; persist the default so
  // the coverage planner and organization settings read the same value.
  const coverageBackfill = await Department.updateMany(
    { $or: [{ minimumCoverage: { $exists: false } }, { minimumCoverage: null }] },
    { $set: { minimumCoverage: 60 } }
  );
  if (coverageBackfill.modifiedCount) {
    console.log(`[SEED] Backfilled coverage floor on ${coverageBackfill.modifiedCount} departments`);
  }

  // Any employee title not yet in the catalogue becomes a designation record.
  // Existing titles also get their department backfilled from the employees who
  // hold them, so older databases gain department-specific form options.
  const titles = (await Employee.distinct("designation")).filter(Boolean);
  const titleDepartments = await Employee.find({ designation: { $in: titles } })
    .select("designation department")
    .lean();
  const departmentByTitle = new Map();
  for (const row of titleDepartments) {
    if (!row.designation || !row.department) continue;
    const key = row.designation.toLowerCase();
    if (!departmentByTitle.has(key)) departmentByTitle.set(key, row.department);
  }

  const existingDesignations = await Designation.find().select("title department");
  const byTitle = new Map(existingDesignations.map((d) => [d.title.toLowerCase(), d]));
  for (const title of titles) {
    const key = title.toLowerCase();
    const department = departmentByTitle.get(key) || "";
    const current = byTitle.get(key);
    if (!current) {
      const created = await Designation.create({ title, department });
      byTitle.set(key, created);
    } else if (!current.department && department) {
      current.department = department;
      await current.save();
    }
  }

  // Existing demo employees predate the skills field; backfill their demo
  // skills once so the assignment engine has useful data on every boot.
  const missingSkills = await Employee.find({
    $or: [{ skills: { $exists: false } }, { skills: { $size: 0 } }],
  });
  for (const employee of missingSkills) {
    const skills = SKILLS_BY_DESIGNATION[employee.designation];
    if (skills?.length) {
      employee.skills = skills;
      await employee.save();
    }
  }
};;
