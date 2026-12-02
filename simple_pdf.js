const PDFDocument = require('pdfkit');
const fs = require('fs');

const doc = new PDFDocument({ margin: 40 });
const out = fs.createWriteStream('fyp-proposal/FYP_Proposal_EMS_Simple.pdf');
doc.pipe(out);

doc.fontSize(12).text('EMPLOYEE MANAGEMENT SYSTEM - FYP PROPOSAL', { align: 'center' });
doc.moveDown(1);
doc.fontSize(11).text('Project: A Web-Based Employee Management System with Attendance, Payroll and Performance Reporting');
doc.moveDown(2);

doc.fontSize(13).font('Helvetica-Bold').text('1. PROJECT TITLE');
doc.fontSize(10).text('A Web-Based Employee Management System with Attendance, Payroll and Performance Reporting');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('2. INTRODUCTION');
doc.fontSize(10).text('Employee administration commonly depends on separate registers, spreadsheets and messages. This creates repeated data entry, slow approvals and difficulty checking the history of attendance, leave and salary calculations. A single web application is proposed to improve accuracy, transparency and availability of information.');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('3. PROBLEM STATEMENT');
doc.fontSize(10).text('Manual or disconnected HR processes make it difficult to maintain up-to-date employee records, calculate attendance-based payroll, monitor leave balances and track assigned work. Users may not know the status of a request, while management lacks a timely consolidated view.');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('4. PROPOSED SOLUTION');
doc.fontSize(10).text('EMS provides a central dashboard and protected modules for employee profiles, attendance, leave, work-from-home requests, payroll, teams, tasks, progress reports, appraisals, notifications, messages and complaints. It uses a browser interface connected to a REST API and database.');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('5. GOALS AND OBJECTIVES');
doc.fontSize(10).text('The project goal is to replace fragmented employee administration with an integrated application that is reliable, secure and practical for daily use.');
doc.moveDown(1);

doc.fontSize(10).text('Key Objectives:');
doc.fontSize(9.5).text('1. Implement secure login and role-based access');
doc.fontSize(9.5).text('2. Maintain employee, team and working-hour records');
doc.fontSize(9.5).text('3. Record attendance and manage leave/WFH requests');
doc.fontSize(9.5).text('4. Generate payroll and pay slips from defined rules');
doc.fontSize(9.5).text('5. Support tasks, progress and appraisal reporting');
doc.fontSize(9.5).text('6. Provide notifications and auditability');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('6. SYSTEM COMPONENTS');
doc.fontSize(10).text('User and Access Management, Employee and Team Management, Attendance and Working Hours, Leave and WFH, Payroll, Work and Performance, Communication and Control.');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('7. EXCLUSIONS');
doc.fontSize(10).text('Bank transfers, government tax filing, native mobile apps, biometric hardware, recruitment, AI-based decisions, multi-company payroll.');
doc.moveDown(1);

doc.fontSize(13).font('Helvetica-Bold').text('8. ARCHITECTURE');
doc.fontSize(10).text('3-tier: React/Vite frontend, Node.js/Express backend, MongoDB/Mongoose database.');

doc.fontSize(13).font('Helvetica-Bold').text('9. GANTT SCHEDULE (8 work packages)');
doc.fontSize(10).text('Phase 1-2: Requirements and design | Phase 3: Authentication and employee modules | Phase 4-5: Attendance, leave and WFH | Phase 6: Payroll and pay slips | Phase 7: Tasks, progress and appraisals | Phase 8: Testing and documentation.');

doc.fontSize(13).font('Helvetica-Bold').text('10. HARDWARE/SOFTWARE REQUIREMENTS');
doc.fontSize(10).text('Dev laptop: Core i3/Ryzen 3, 8GB RAM, 20GB disk | Deployment: 2 cores, 4GB RAM, stable network | Client: Modern browser | DB: MongoDB Community Edition');

doc.fontSize(13).font('Helvetica-Bold').text('11. TOOLS AND TECHNOLOGIES');
doc.fontSize(10).text('React, Vite, Node.js, Express, MongoDB, Mongoose, JWT, bcryptjs, PDFKit, Git, VS Code, Postman, MongoDB Compass.');

doc.fontSize(13).font('Helvetica-Bold').text('12. DEVELOPMENT METHODOLOGY');
doc.fontSize(10).text('Agile approach with short iterations: Planning -> Design -> Implementation -> Testing -> Review.');

doc.fontSize(13).font('Helvetica-Bold').text('13. KEY REQUIREMENTS');
doc.fontSize(10).text('FR: Role-based login, dashboards, password reset, clock in/out, attendance history, leave requests, payslips, task management, manager approvals, HR employee management, user CRUD, notifications, realtime chat, file uploads.');
doc.fontSize(10).text('NFR: Hashed passwords, role-based authorization, audit logging, responsive pages, non-blocking dashboards, low-latency chat, clear navigation, validated forms, useful error messages, modular APIs, mobile access, cloud deployable, REST API, MongoDB storage, email service, Socket.io.');

doc.fontSize(13).font('Helvetica-Bold').text('14. EXPECTED OUTCOMES');
doc.fontSize(10).text('Working web application prototype, source code repository, database design documentation, test evidence, user guide and final report.');

doc.fontSize(10).text('Benefits: Consolidated employee administration workflow; employees gain visibility of attendance, requests, tasks and pay slips; managers gain controlled review capability; administrators gain reports and audit history.');

doc.end();
console.log('Done');
