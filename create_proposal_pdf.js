const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const doc = new PDFDocument({ 
  margin: 40,
  size: 'A4'
});
const out = fs.createWriteStream(path.join('fyp-proposal', 'FYP_Proposal_EMS_A4.pdf'));
doc.pipe(out);

// Track pages
let pageNum = 0;

doc.fontSize(9);

// Helper: add section heading
const sec = (title, size = 13) => {
  doc.fontSize(size).font('Helvetica-Bold').text(title, { underline: true });
  doc.moveDown(0.15);
};

// Helper: add body paragraph
const p = (text, indent = 0) => {
  doc.fontSize(9.5).font('Helvetica').text(text, { indent });
  doc.moveDown(0.1);
};

// Helper: add bullet
const bullet = (text) => {
  doc.fontSize(9.5).font('Helvetica').text('  ' + text);
  doc.moveDown(0.08);
};

// Helper: simple table
const table = (headers, rows, widths) => {
  const pageW = doc.page.info.width - 80;
  const cols = widths || headers.map(() => pageW / headers.length);
  
  doc.fontSize(8).font('Helvetica-Bold');
  let x = 40;
  for (let i = 0; i < headers.length; i++) {
    doc.text(headers[i], x, doc.y);
    x += cols[i];
  }
  doc.moveDown();
  
  doc.fontSize(8).font('Helvetica');
  for (const row of rows) {
    x = 40;
    for (let i = 0; i < row.length; i++) {
      doc.text(String(row[i]), x, doc.y);
      x += cols[i];
    }
    doc.moveDown();
  }
  doc.moveDown(0.2);
};

// ──────────────────────────────────────────────
// TITLE BLOCK
// ──────────────────────────────────────────────
doc.fontSize(16).text('FYP PROPOSAL', { align: 'center', underline: true });
doc.fontSize(13).text('Employee Management System', { align: 'center' });
doc.fontSize(10).text('A Web-Based System with Attendance, Payroll and Performance Reporting', { align: 'center' });
doc.moveDown(0.5);

// ──────────────────────────────────────────────
// 1. PROJECT TITLE
// ──────────────────────────────────────────────
sec('1. Project Title', 13);
p('A Web-Based Employee Management System with Attendance, Payroll and Performance Reporting');

// ──────────────────────────────────────────────
// 2. INTRODUCTION
// ──────────────────────────────────────────────
sec('2. Introduction', 13);
p('Employee administration commonly depends on separate registers, spreadsheets and messages. This creates repeated data entry, slow approvals and difficulty checking the history of attendance, leave and salary calculations. A single web application is proposed to improve accuracy, transparency and availability of information.');

// 2.1 Problem Statement
sec('2.1 Problem Statement', 11);
p('Manual or disconnected HR processes make it difficult to maintain up-to-date employee records, calculate attendance-based payroll, monitor leave balances and track assigned work. Users may not know the status of a request, while management lacks a timely consolidated view.');

// 2.2 Proposed Solution
sec('2.2 Proposed Solution', 11);
p('EMS provides a central dashboard and protected modules for employee profiles, attendance, leave, work-from-home requests, payroll, teams, tasks, progress reports, appraisals, notifications, messages and complaints. It uses a browser interface connected to a REST API and database.');

// ──────────────────────────────────────────────
// 3. PROJECT OVERVIEW
// ──────────────────────────────────────────────
sec('3. Project Overview Statement', 13);
p('The proposed Employee Management System (EMS) is a web-based application for small and medium organisations. It centralises employee records, attendance, leave and work from home requests, payroll, tasks and performance reporting in one role-based system. The application reduces spreadsheet duplication, makes routine approvals traceable and gives employees access to their own records and pay slips.');

// 3.1 Project Identification
sec('3.1 Project Identification', 11);
table(
  ['Item', 'Details'],
  [
    ['Project Title', 'A Web-Based Employee Management System with Attendance, Payroll and Performance Reporting'],
    ['Project Type', 'Development'],
    ['Development Approach', 'Object-oriented, web-based'],
    ['Target Users', 'Administrator, HR staff, managers and employees'],
    ['Platform', 'Responsive web application'],
  ],
  [4.5, 5.5]
);

// 3.2 Project Members
sec('3.2 Project Members', 11);
table(
  ['Roll No.', 'Project Member', 'Email Address', 'Signature'],
  [
    ['', '', '', ''],
    ['', '', '', ''],
    ['', '', '', ''],
  ],
  [1.0, 2.1, 2.4, 1.1]
);

// 3.3 Goal and Success Criteria
sec('3.3 Goal and Success Criteria', 11);
p('Goal: To design and implement a secure and easy to use system that automates essential employee administration and provides reliable management information.');
bullet('Role based access works for Admin, HR, Manager and Employee users.');
bullet('Attendance, leave and payroll calculations produce consistent records and downloadable pay slips.');
bullet('Managers can assign tasks and review progress; employees can see their own information.');
bullet('The system maintains audit records for important administrative actions.');

// ──────────────────────────────────────────────
// 4. GOALS AND OBJECTIVES
// ──────────────────────────────────────────────
sec('4. Project Goals and Objectives', 13);
p('The project goal is to replace fragmented employee administration with an integrated application that is reliable, secure and practical for daily use.');

table(
  ['No.', 'Objective', 'Evidence of Completion'],
  [
    ['1', 'Implement secure login and role based access', 'Users see only permitted modules and actions'],
    ['2', 'Maintain employee, team and working-hour records', 'Authorised staff can create, update and search records'],
    ['3', 'Record attendance and manage leave/WFH requests', 'Clocking and approval history are available per employee'],
    ['4', 'Generate payroll and pay slips from defined rules', 'A payroll period produces employee pay slips and summaries'],
    ['5', 'Support tasks, progress and appraisal reporting', 'Managers can assign work and review submitted progress'],
    ['6', 'Provide notifications and auditability', 'Important actions generate alerts and audit entries'],
  ],
  [1.0, 3.5, 2.0]
);

// 4.1 Assumptions and Risks
sec('4.1 Assumptions and Risks', 11);
table(
  ['Area', 'Key Point'],
  [
    ['Assumption', 'Users have a modern browser and reliable network connection'],
    ['Risk', 'Incorrect payroll rules could affect calculated salary; rules will be reviewed and tested with sample cases'],
    ['Risk', 'Scope may exceed available time; core modules are prioritised before optional features'],
    ['Risk', 'Sensitive records require protection; authentication, role checks and audit logs are used'],
  ],
  [2.5, 4.0]
);

// ──────────────────────────────────────────────
// 5. HIGH LEVEL SYSTEM COMPONENTS
// ──────────────────────────────────────────────
sec('5. High Level System Components', 13);
table(
  ['Component', 'Purpose'],
  [
    ['User and Access Management', 'Authentication, password reset, roles and user accounts'],
    ['Employee and Team Management', 'Employee profiles, departments/teams and reporting relationships'],
    ['Attendance and Working Hours', 'Clock in/out, daily records, lateness, overtime and policy settings'],
    ['Leave and WFH', 'Applications, balances, manager decisions and request history'],
    ['Payroll', 'Salary components, calculations, payroll periods and PDF pay slips'],
    ['Work and Performance', 'Tasks, progress reports and appraisal requests'],
    ['Communication and Control', 'Notifications, chat, complaints, email outbox and audit logs'],
  ],
  [3.0, 5.5]
);

// ──────────────────────────────────────────────
// 6. OPTIONAL FUNCTIONAL UNITS
// ──────────────────────────────────────────────
sec('6. Optional Functional Units', 11);
table(
  ['Optional Unit', 'Reason for Optional Status'],
  [
    ['Cloudinary profile image storage', 'Useful for richer profiles but not needed for core HR workflows'],
    ['Email delivery integration', 'The system can retain an email outbox during initial development'],
    ['Advanced dashboards and export reports', 'Core reporting is delivered
