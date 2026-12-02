const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const doc = new PDFDocument({ margin: 40 });
const out = fs.createWriteStream(path.join('fyp-proposal', 'FYP_Proposal_EMS.pdf'));
doc.pipe(out);

let pageCount = 0;

doc.registerFontkit();

// Helper functions
const addHeading = (text, size = 14) => {
  doc.fontSize(size).text(text, { underline: true });
  doc.moveDown(0.3);
};

const addParagraph = (text, indent = 0) => {
  doc.fontSize(10).text(text, { indent });
  doc.moveDown(0.15);
};

const addBullet = (text) => {
  doc.fontSize(10);
  doc.save();
  doc.rect(doc.page.info.width - 25, doc.y, 5, 5);
  doc.restore();
  doc.text('  ' + text);
  doc.moveDown(0.1);
};

const addTable = (headers, rows, colWidths) => {
  // Calculate column widths if not provided
  if (!colWidths) {
    const pageWidth = doc.page.info.width - 80;
    colWidths = headers.map(() => pageWidth / headers.length);
  }
  
  // Header row
  doc.fontSize(9).font('Helvetica-Bold');
  let xStart = 40;
  for (let i = 0; i < headers.length; i++) {
    doc.text(headers[i], xStart, doc.y);
    xStart += colWidths[i];
  }
  doc.moveDown();
  
  // Data rows
  doc.fontSize(8).font('Helvetica');
  for (const row of rows) {
    xStart = 40;
    for (let i = 0; i < row.length; i++) {
      doc.text(String(row[i]), xStart, doc.y);
      xStart += colWidths[i];
    }
    doc.moveDown();
  }
  doc.moveDown(0.3);
};

// Title
doc.fontSize(18).text('FYP PROPOSAL', { align: 'center', underline: true });
doc.fontSize(14).text('Employee Management System', { align: 'center' });
doc.fontSize(11).text('A Web-Based System with Attendance, Payroll and Performance Reporting', { align: 'center' });
doc.moveDown(1);

// Project Title section
addHeading('1. Project Title', 13);
addParagraph('A Web-Based Employee Management System with Attendance, Payroll and Performance Reporting');

// Introduction
addHeading('2. Introduction', 13);
addParagraph('Employee administration commonly depends on separate registers, spreadsheets and messages. This creates repeated data entry, slow approvals and difficulty checking the history of attendance, leave and salary calculations. A single web application is proposed to improve accuracy, transparency and availability of information.');

// Problem Statement
addHeading('2.1 Problem Statement', 11);
addParagraph('Manual or disconnected HR processes make it difficult to maintain up-to-date employee records, calculate attendance-based payroll, monitor leave balances and track assigned work. Users may not know the status of a request, while management lacks a timely consolidated view.');

// Proposed Solution
addHeading('2.2 Proposed Solution', 11);
addParagraph('EMS provides a central dashboard and protected modules for employee profiles, attendance, leave, work-from-home requests, payroll, teams, tasks, progress reports, appraisals, notifications, messages and complaints. It uses a browser interface connected to a REST API and database.');

// Project Overview
addHeading('3. Project Overview Statement', 13);
addParagraph('The proposed Employee Management System (EMS) is a web-based application for small and medium organisations. It centralises employee records, attendance, leave and work from home requests, payroll, tasks and performance reporting in one role-based system. The application reduces spreadsheet duplication, makes routine approvals traceable and gives employees access to their own records and pay slips.');

// Project Identification
addHeading('3.1 Project Identification', 11);
addTable(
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

// Goals and Objectives
addHeading('4. Project Goals and Objectives', 13);
addParagraph('The project goal is to replace fragmented employee administration with an integrated application that is reliable, secure and practical for daily use.');

addTable(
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

// Assumptions and Risks
addHeading('4.1 Assumptions and Risks', 11);
addTable(
  ['Area', 'Key Point'],
  [
    ['Assumption', 'Users have a modern browser and reliable network connection'],
    ['Risk', 'Incorrect payroll rules could affect calculated salary; rules will be reviewed and tested with sample cases'],
    ['Risk', 'Scope may exceed available time; core modules are prioritised before optional features'],
    ['Risk', 'Sensitive records require protection; authentication, role checks and audit logs are used'],
  ],
  [2.5, 4.0]
);

// System Components
addHeading('5. High Level System Components', 13);
addTable(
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

// Optional Functional Units
addHeading('6. Optional Functional Units', 11);
addTable(
  ['Optional Unit', 'Reason for Optional Status'],
  [
    ['Cloudinary profile image storage', 'Useful for richer profiles but not needed for core HR workflows'],
    ['Email delivery integration', 'The system can retain an email outbox during initial development'],
    ['Advanced dashboards and export reports', 'Core reporting is delivered first'],
    ['Single sign on and directory integration', 'Requires access to an external organisation directory'],
  ],
  [2.5, 4.0]
);

// Exclusions
addHeading('7. Exclusions', 11);
const exclusions = [
  'Bank transfer or actual salary disbursement',
  'Government tax filing, social security or statutory compliance submission',
  'Native Android or iOS applications; the web interface remains responsive for mobile browsers',
  'Biometric hardware, physical access control and offline synchronisation',
  'Recruitment, learning management, multi-company and multi-currency payroll',
  'AI based decisions about salary, attendance or performance',
];
exclusions.forEach((item, i) => {
  addBullet(item);
});

// Architecture
addHeading('8. Application Architecture', 13);
addParagraph('EMS follows a three tier architecture. The React client provides the user interface. The Express server exposes protected REST endpoints and applies business rules. MongoDB stores application data through Mongoose models.');

addTable(
  ['Layer', 'Technology', 'Responsibility'],
  [
    ['Presentation', 'React, Vite, React Router', 'Responsive pages, dashboards, forms and role based navigation'],
    ['Application', 'Node.js, Express', 'REST API, authentication, validation, calculations and notifications'],
    ['Data', 'MongoDB, Mongoose', 'Persistent storag
