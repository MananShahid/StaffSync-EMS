// Builds the FYP proposal in the same format as the previously submitted
// proposal (Abdul Manan 49.pdf): cover page with abstract, contents with dot
// leaders, sections 1-4, requirement tables, Gantt tables and specifications.
// Content is updated to the EMS as it exists in this repository.
const JSZip = require('jszip');
const fs = require('fs');
const path = require('path');

const BODY = 'Times New Roman';
const CONTENT_W = 9638;
const RULE = '808080';

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── primitives ───────────────────────────────────────────────────────────
function run(text, o = {}) {
  const rPr = [
    o.font ? `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:cs="${o.font}"/>` : '',
    o.b ? '<w:b/>' : '',
    o.i ? '<w:i/>' : '',
    o.caps ? '<w:caps/>' : '',
    o.color ? `<w:color w:val="${o.color}"/>` : '',
    o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '',
    o.spacing ? `<w:spacing w:val="${o.spacing}"/>` : '',
    o.underline ? '<w:u w:val="single"/>' : '',
  ].join('');
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function p(runs, o = {}) {
  const pPr = [
    o.style ? `<w:pStyle w:val="${o.style}"/>` : '',
    o.pageBreak ? '<w:pageBreakBefore/>' : '',
    o.keepNext ? '<w:keepNext/>' : '',
    o.tabs || '',
    o.align ? `<w:jc w:val="${o.align}"/>` : '',
    `<w:spacing w:before="${o.before || 0}" w:after="${o.after || 0}" w:line="${o.line || 360}" w:lineRule="auto"/>`,
    o.left != null || o.hanging != null
      ? `<w:ind w:left="${o.left || 0}"${o.hanging != null ? ` w:hanging="${o.hanging}"` : ''}/>`
      : '',
    o.border
      ? `<w:pBdr><w:bottom w:val="single" w:sz="${o.border.sz || 6}" w:space="4" w:color="${o.border.color || RULE}"/></w:pBdr>`
      : '',
    o.shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shd}"/>` : '',
  ].join('');
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${(Array.isArray(runs) ? runs : [runs]).join('')}</w:p>`;
}

const txt = (t, o = {}, po = {}) => p([run(t, o)], po);

function h1(t, o = {}) {
  return p([run(t, { b: true, sz: 28 })], {
    style: 'Heading1',
    before: 320,
    after: 160,
    keepNext: true,
    line: 300,
    ...o,
  });
}
function h2(t) {
  return p([run(t, { b: true, sz: 25 })], {
    style: 'Heading2',
    before: 260,
    after: 100,
    keepNext: true,
    line: 300,
  });
}
function h3(t) {
  return p([run(t, { b: true, sz: 24, i: true })], {
    style: 'Heading3',
    before: 200,
    after: 80,
    keepNext: true,
    line: 300,
  });
}
const body = (runs, o = {}) => p(Array.isArray(runs) ? runs : [run(runs, { sz: 24 })], { after: 160, align: 'both', ...o });
const bullet = (runs) =>
  p([run('•', { sz: 24 }), '<w:r><w:tab/></w:r>', ...(Array.isArray(runs) ? runs : [run(runs, { sz: 24 })])], {
    after: 100,
    left: 720,
    hanging: 360,
    tabs: '<w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs>',
    align: 'both',
  });
const caption = (t) =>
  p([run(t, { i: true, sz: 19 })], { before: 100, after: 220, align: 'center', line: 240 });

// ── table ────────────────────────────────────────────────────────────────
function cellXml(c, width, fs_) {
  if (c.vmerge === 'continue') {
    return (
      `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:vMerge/>` +
      `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill || 'FFFFFF'}"/>` +
      `<w:vAlign w:val="top"/></w:tcPr><w:p/></w:tc>`
    );
  }
  const fill = c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : '';
  const paras = (c.paras || [[run(c.t || '', { b: c.b, sz: fs_ })]])
    .map((rs) =>
      p(rs, { align: c.align || 'left', line: c.line || 240, after: 0, before: 0 })
    )
    .join('');
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
    `${c.vmerge === 'restart' ? '<w:vMerge w:val="restart"/>' : ''}` +
    `${fill}<w:vAlign w:val="${c.valign || 'top'}"/></w:tcPr>${paras || '<w:p/>'}</w:tc>`
  );
}

function table(rows, widths, o = {}) {
  const fs_ = o.sz || 20;
  const borders =
    '<w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${RULE}"/>`)
      .join('') +
    '</w:tblBorders>';
  const trs = rows
    .map((cells, ri) => {
      const isHead = o.header && ri === 0;
      const tcs = cells
        .map((raw, ci) => {
          const c = typeof raw === 'string' ? { t: raw } : raw;
          if (isHead) {
            c.b = true;
            c.fill = c.fill || 'D9D9D9';
            c.align = c.align || 'center';
            c.valign = 'center';
            c.paras = [[run(c.t || '', { b: true, sz: fs_ })]];
          }
          return cellXml(c, widths[ci], fs_);
        })
        .join('');
      return `<w:tr><w:trPr>${isHead ? '<w:tblHeader/>' : '<w:cantSplit/>'}</w:trPr>${tcs}</w:tr>`;
    })
    .join('');
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>` +
    `<w:tblLayout w:type="fixed"/>${borders}` +
    `<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>` +
    `<w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>` +
    `</w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${trs}</w:tbl>` +
    p([], { after: 0, line: 60 })
  );
}

// ── content ──────────────────────────────────────────────────────────────
const parts = [];
const P = (x) => parts.push(x);

// ===== COVER ============================================================
P(p([], { after: 0, line: 240 }));
P(p([], { after: 0, line: 240 }));
P(
  txt('Final Year Project Proposal', { b: true, sz: 32 }, {
    align: 'center',
    after: 220,
    line: 240,
  })
);
P(
  txt('Employee Management System (EMS)', { b: true, sz: 44 }, {
    align: 'center',
    after: 320,
    line: 260,
  })
);

P(txt('Abstract of Proposal', { b: true, sz: 26 }, { before: 200, after: 120 }));
P(
  body(
    'Human resource operations and workforce monitoring in many mid-sized organisations still rely on fragmented systems, manual spreadsheets and physical paperwork. Daily attendance, leave approvals, task allocation and payroll computation are handled in separate places, which makes them slow, error-prone and difficult to audit. This proposal presents the Employee Management System (EMS), a centralised web platform that automates these core workflows. EMS provides role-based access for Employees, Managers, HR and Administrators, and covers daily attendance and work-from-home tracking, leave processing with automatic balance updates, task assignment with an explainable assignee recommendation score, team and departmental coverage planning, payroll generation with downloadable PDF pay slips, appraisals, complaints, recruitment, asset custody, notifications and messaging. The system is built on the MERN stack — MongoDB, Express.js, React and Node.js — with JSON Web Token authentication held in an httpOnly cookie, a single editable working-hours policy that drives attendance, leave and coverage, one documented payroll formula, and a complete audit trail of privileged actions. All figures the system produces are deterministic and explainable, so employees, managers and HR can see exactly how each result was reached.'
  )
);

// ===== CONTENTS =========================================================
P(p([], { pageBreak: true }));
P(txt('Contents', { b: true, sz: 28 }, { after: 240, line: 300 }));

const toc = [
  ['1', '1. Introduction'],
  ['2', '1.1. Project Title'],
  ['2', '1.2. Project Overview Statement'],
  ['1', '2. Project Overview'],
  ['2', '2.1. Project Details'],
  ['2', '2.2. Project Goal'],
  ['2', '2.3. Objectives'],
  ['2', '2.4. Project Success Criteria'],
  ['2', '2.5. Assumptions, Risks, and Obstacles'],
  ['2', '2.6. Project Classification'],
  ['1', '3. System Design and Requirements'],
  ['2', '3.1. High-Level System Architecture'],
  ['2', '3.2. Functional Requirements'],
  ['2', '3.3. Non-Functional Requirements'],
  ['2', '3.4. List of Optional Functional Units'],
  ['1', '4. Project Management and Specifications'],
  ['2', '4.1. Detailed 32-Week Gantt Chart Breakdown'],
  ['2', '4.2. Hardware & Software Specifications'],
];

const tocPages = fs.existsSync('.tmp_toc.json')
  ? JSON.parse(fs.readFileSync('.tmp_toc.json', 'utf8').replace(/^\uFEFF/, ''))
  : {};
toc.forEach(([lvl, title]) => {
  const pg = tocPages[title] != null ? String(tocPages[title]) : '00';
  P(
    p(
      [
        run(title, { b: lvl === '1', sz: 24 }),
        '<w:r><w:tab/></w:r>',
        run(pg, { sz: 24 }),
      ],
      {
        tabs: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${CONTENT_W}"/></w:tabs>`,
        left: lvl === '2' ? 480 : 0,
        after: lvl === '1' ? 120 : 60,
        line: 300,
      }
    )
  );
});

// ===== 1. INTRODUCTION ==================================================
P(h1('1. Introduction'));

P(h2('1.1. Project Title'));
P(p([run('Employee Management System (EMS)', { b: true, sz: 24 })], { after: 140, align: 'left' }));
P(
  body(
    'The title names the class of product, its delivery platform and its scope. “Employee Management System” identifies a web-based platform that manages the employment relationship rather than a single function such as payroll; “(EMS)” fixes the abbreviation used throughout this document and the delivered software.'
  )
);

P(h2('1.2. Project Overview Statement'));
P(
  body(
    'The Employee Management System (EMS) is a modern web application designed to streamline workplace human resource management, attendance tracking, task delegation and payroll processing. By digitising corporate workflows and structuring single-level, role-routed approvals, EMS reduces administrative overhead, removes duplicated manual data entry and keeps operational tracking transparent across departments.'
  )
);
P(
  body(
    'The delivered system serves four login roles. Administrators own policy, user accounts and organisation master data. HR owns the employee lifecycle, payroll and recruitment. Managers own their department and direct reports. Employees act on their own records. A second dimension applies to administrators: exactly one account holds super-administrator authority, which is protected by a unique database index. Every privileged action is written to an audit trail, and every calculated figure — lateness, worked minutes, overtime, leave days, salary, recommendation scores and coverage status — is produced by deterministic rules from one editable policy document.'
  )
);

// ===== 2. PROJECT OVERVIEW ==============================================
P(h1('2. Project Overview'));

P(h2('2.1. Project Details'));
P(
  table(
    [
      ['Roll No(s)', 'Project Members', 'Reg No', 'Email Address'],
      ['115127', 'Abdul Manan (Leader)', '2021-gcg-124', 'mananshahid0786@gmail.com'],
      ['115111', 'Hussnain Sarwar', '2023-gch-13', 'hussnain14733@gmail.com'],
    ],
    [1500, 3100, 2200, 2838],
    { header: true, sz: 20 }
  )
);
P(txt('Project Supervisor:  Prof. Waheed Hassan', { sz: 22 }, { after: 200 }));

P(h2('2.2. Project Goal'));
P(
  body(
    'The primary goal of EMS is to establish a secure, reliable and user-friendly web portal that centralises workforce governance. The platform replaces disjointed spreadsheet tracking with automated attendance logging, policy-driven leave and payroll calculations, structured approval routing and clear operational reporting, so that human resource decisions are consistent, traceable and quick to make.'
  )
);

P(h2('2.3. Objectives'));
[
  ['Role-Based Access Control: ', 'provide secure JWT-based authentication with distinct permissions for Employee, Manager, HR and Admin, enforced first at the route and again on each individual record.'],
  ['Attendance and Time Tracking: ', 'record clock-in and clock-out against a configurable working-hours policy, compute lateness, worked minutes and overtime automatically, and support formal leave, work-from-home and attendance-correction requests.'],
  ['Task and Performance Management: ', 'allow managers to delegate work, track progress against deadlines and review submissions, with an assignee recommendation score that explains why a candidate was suggested.'],
  ['Payroll Automation: ', 'generate monthly payroll from attendance and leave data using one documented formula, and issue a downloadable PDF pay slip to every employee.'],
  ['Operational Visibility: ', 'give each role a dashboard suited to its responsibility, plus departmental coverage planning and generated progress reports that turn attendance and task data into a readable narrative.'],
  ['Governance and Traceability: ', 'record every privileged action in an audit trail, keep an audible email outbox and maintain an append-only asset custody history.'],
].forEach((o) => P(bullet([run(o[0], { b: true, sz: 24 }), run(o[1], { sz: 24 })])));

P(h2('2.4. Project Success Criteria'));
[
  'Authenticated access control ensures total functional isolation between employee, manager, HR and administrator users, including record-level scoping for managers.',
  'Attendance tracking logs daily clock-ins while preventing duplicate entries for the same employee and day, and correctly derives late, worked and overtime minutes.',
  'Leave and work-from-home workflows update balances, mark attendance and notify approvers without manual intervention, and refuse self-approval.',
  'Payroll runs from stored attendance and leave data, produces a consistent net salary and a downloadable PDF pay slip for each employee.',
  'Every feature in the functional requirements table is reachable from the interface of at least one role, and no role can reach a feature that is not granted to it.',
  'Administrative security maintains a filterable audit log of critical actions, and the server rejects unauthenticated or out-of-scope requests with the correct status code.',
].forEach((s) => P(bullet([run(s, { sz: 24 })])));

P(h2('2.5. Assumptions, Risks, and Obstacles'));
P(txt('Assumptions:', { b: true, sz: 24 }, { before: 100, after: 60 }));
[
  'Users access the platform through a modern web browser on a reliable network connection.',
  'Organisational role structures, departments, designations and initial employee master data are provided during setup.',
  'The organisation accepts a standard working-hours policy, defaulting to a 09:00 start, a 15-minute lateness threshold and an eight-hour standard day.',
  'SMTP credentials are available for transactional email; without them, every message is retained in the in-application outbox.',
].forEach((s) => P(bullet([run(s, { sz: 24 })])));

P(txt('Risks & Mitigations:', { b: true, sz: 24 }, { before: 140, after: 60 }));
[
  ['Unauthorised access. ', 'Mitigation: bcryptjs password hashing, httpOnly JWT cookies with expiry, role middleware and record-level ownership checks on every controller.'],
  ['Payroll inconsistency. ', 'Mitigation: one payroll module as the single source of formula, strict schema validation, and a preview mode that calculates without writing.'],
  ['Loss of accountability. ', 'Mitigation: append-only audit entries for logins, role changes, deletions, approvals and overrides, plus a retained email outbox.'],
  ['Data loss during development. ', 'Mitigation: a fixed on-disk MongoDB data directory, seeded demo data that is idempotent, and version control for all source code.'],
].forEach((o) => P(bullet([run(o[0], { b: true, sz: 24 }), run(o[1], { sz: 24 })])));

P(txt('Obstacles:', { b: true, sz: 24 }, { before: 140, after: 60 }));
[
  'Designing approval state machines that remain correct when a request is rejected, re-routed or overridden by an administrator.',
  'Keeping payroll, leave balances and attendance consistent when several of them change within the same operation.',
].forEach((s) => P(bullet([run(s, { sz: 24 })])));

P(h2('2.6. Project Classification'));
[
  ['Project Type: ', 'Development (Full-Stack Web Application).'],
  ['Target End Users: ', 'Employees, Department Managers, HR Personnel and System Administrators.'],
  ['Development Technology: ', 'MERN stack (MongoDB, Express.js, React.js, Node.js), REST APIs, JWT cookie authentication, PDFKit and Nodemailer.'],
  ['Platform: ', 'Responsive web application for desktop and mobile web browsers.'],
].forEach((o) => P(bullet([run(o[0], { b: true, sz: 24 }), run(o[1], { sz: 24 })])));

// ===== 3. SYSTEM DESIGN =================================================
P(h1('3. System Design and Requirements'));

P(h2('3.1. High-Level System Architecture'));
P(
  body(
    'EMS follows a standard web-based three-tier architecture. The presentation layer is a React 18 single-page application built by Vite 6 and served by Express in production; the application layer is an Express 4 REST API on Node.js; and the data layer is MongoDB accessed through Mongoose 8. File uploads and generated pay slips are stored on the server and served statically. There is no database-level foreign key, so relationships are enforced by controller logic and Mongoose schema validation.'
  )
);
P(
  body(
    'Authorisation is layered rather than shared. The route table applies coarse role guards, controllers apply record-level scoping so a manager only sees their own department and direct reports, approval controllers re-derive whether the caller is the routed approver, and the interface hides pages a role cannot open. The interface is treated as a convenience; the server remains the security boundary. One working-hours policy document drives attendance, leave and coverage calculations, while payroll uses one documented formula of its own, which keeps every derived number consistent across the system.'
  )
);

P(h2('3.2. Functional Requirements'));
const reqRows = [
  ['Module / Domain', 'Requirement', 'Functional Requirements & Features Description'],
];
const reqs = [
  ['Authentication', '1. Role-Based Authentication', 'Employees, managers, HR and administrators sign in with email and password. The server issues an httpOnly JWT cookie, and every request is authenticated before it reaches a controller.'],
  ['', '2. Role-Based Dashboards', 'Each role lands on a dashboard built from its own data: organisation analytics for admin and HR, team metrics for managers, and a self-service summary for employees.'],
  ['', '3. Password Reset', 'Time-limited, single-use reset tokens are delivered by email, and the response is identical whether or not the address exists.'],
  ['', '4. Super-Administrator Governance', 'Exactly one administrator holds super-admin authority, enforced by a unique index. Only that account can create administrators, view the administrator roster and transfer authority.'],
  ['Employee Module', '5. Attendance Clock-In / Clock-Out', 'Employees clock in and out once per day. Lateness, worked minutes and overtime are derived from the working-hours policy, and administrators cannot clock in at all.'],
  ['', '6. Attendance Correction Requests', 'An employee submits corrected times and a reason; the original values are preserved and the routed approver decides.'],
  ['', '7. Leave Management', 'Business days are counted against the policy calendar, balances and overlaps are validated, and approval updates the balance and marks attendance as leave.'],
  ['', '8. Work-From-Home Requests', 'Working days only, one active request per day, and the day is marked as work-from-home on submission and confirmed on approval.'],
  ['', '9. Task Progress', 'Employees view assigned work, update progress, submit for review and read reviewer feedback.'],
  ['', '10. Employee Profile and Documents', 'Employees maintain permitted profile fields and upload a profile photo (up to 2 MB) and a CV (up to 5 MB).'],
  ['', '11. Payslip Access', 'Each employee can view and download the PDF pay slip for any payroll period in which they were paid.'],
  ['Manager Module', '12. Team Management', 'Managers, HR and administrators create teams; the creator becomes the lead and manages membership. Managers, HR and administrators see every team, while employees see only the teams they belong to.'],
  ['', '13. Work Assignment', 'Managers and administrators assign tasks with priority, due date and required skills, then review submitted work and mark it complete.'],
  ['', '14. Assignee Recommendation', 'An explainable score of 55% skill match, 30% workload balance and 15% leave availability ranks eligible candidates, with reasons returned for each result.'],
  ['', '15. Team Approvals and Reviews', 'Managers decide leave, work-from-home and attendance corrections for their department and direct reports, and review appraisals and progress.'],
  ['HR Module', '16. Employee Lifecycle', 'HR creates employee and manager records, edits staff records and activates or deactivates them, but cannot create or deactivate HR and administrator accounts. Employee codes are generated sequentially and each record is paired with a login.'],
  ['', '17. Attendance and Leave Administration', 'HR reviews organisation-wide attendance, oversees the whole leave queue, applies audited time corrections and receives emailed reminders for pending leave that is about to start.'],
  ['', '18. Payroll Management', 'HR previews, generates and deletes payroll for a period, applying overtime at 1.5x the hourly rate, unpaid-leave deductions and the configured late penalty. A PDF pay slip is generated for each employee and announced by email and in-app notification.'],
  ['', '19. Asset Inventory and Custody', 'HR records assets with generated tags, assigns them to employees and maintains an append-only custody history with returned-by information.'],
  ['', '20. Recruitment', 'Candidates move through applied, screening, interview, offer and hired stages; hiring validates the department and designation and creates the employee account.'],
  ['', '21. Working-Hours Policy', 'One policy document sets office hours, the lateness threshold, standard hours, weekend days and leave entitlements, and is used by the attendance, leave and coverage calculations.'],
  ['', '22. Coverage Planner', 'For each working day and department the system compares available staff with the minimum coverage percentage and reports gap, at-risk or covered.'],
  ['', '23. Appraisals and Complaints', 'Employees request appraisals against their own progress reports; complaints are visible only to the submitting employee and to HR and administrators.'],
  ['', '24. Announcements and Email Outbox', 'Administrators and HR broadcast announcements to everyone and managers to their own department, and every generated email is recorded in an auditable outbox.'],
  ['Admin Module', '25. User and Role Management', 'Administrators manage accounts, roles and activation status, and can permanently remove an account through a documented cascade.'],
  ['', '26. Organisation Master Data', 'Administrators maintain departments, designations, department managers and the minimum coverage percentage used by the planner.'],
  ['', '27. Audit Logs and Analytics', 'A filterable audit trail records the actor, action, target and time of every privileged operation, alongside organisation-wide analytics.'],
  ['Shared Workflows', '28. Notifications', 'In-application notifications alert users to task assignments, leave and work-from-home decisions, payroll and announcements.'],
  ['', '29. Chat', 'Users exchange direct and general-channel messages with unread badges; conversations are retrieved by polling rather than a live socket.'],
  ['', '30. Progress Reports', 'Reports combine attendance, task and payroll data into metrics and a generated narrative, optionally rephrased by an AI model when a key is configured.'],
];
let lastModule = null;
reqs.forEach((r, i) => {
  const moduleCell = r[0]
    ? { t: r[0], b: true, vmerge: 'restart', align: 'center', valign: 'center' }
    : { vmerge: 'continue' };
  if (r[0]) lastModule = r[0];
  reqRows.push([moduleCell, { t: r[1], b: true }, { t: r[2] }]);
});
P(table(reqRows, [1500, 2600, 5538], { header: true, sz: 19 }));

P(h2('3.3. Non-Functional Requirements'));
const nfrRows = [['Quality Attribute', 'Non-Functional Specifications']];
const nfr = [
  ['Security', [
    'Passwords are stored as bcrypt hashes (bcryptjs) and are never returned by any endpoint.',
    'Every request is authorised by role middleware and again by record-level ownership checks.',
    'Privileged actions are written to an immutable audit trail with actor, target and IP address.',
  ]],
  ['Performance', [
    'Common pages and routine requests complete within an acceptable response time under normal usage.',
    'Dashboards and reports load efficiently without blocking other application functions.',
    'Background polling is spaced (15 s notifications and employee revision, 8 s unread badge, 4 s on the open chat screen, 20 s approval queues) so idle clients do not overload the API.',
  ]],
  ['Usability', [
    'Navigation is role-specific, so each user sees only the sections they can use.',
    'Forms validate input on the client and display clear, human-readable error messages from the server.',
    'The interface is responsive and usable on desktop and mobile screen sizes.',
  ]],
  ['Reliability & Integrity', [
    'A unique index prevents duplicate attendance records for the same employee and day.',
    'Leave dates, balances and overlaps are validated before a request is stored.',
    'Payroll records are consistent and are always derived from valid attendance and leave data.',
    'Approval decisions and their side effects are saved together, so balances, attendance and status never disagree.',
  ]],
  ['Scalability & Platform', [
    'A modular backend separates routes, controllers, models and utilities so features can be extended independently.',
    'Twenty-three Mongoose schemas model the domain with explicit indexes for the queries the system runs.',
    'The application runs on Windows or Linux and can be deployed to a cloud host.',
  ]],
  ['Compatibility & Privacy', [
    'The frontend and backend integrate exclusively through REST APIs, allowing either tier to be replaced independently.',
    'MongoDB document storage keeps related records together and supports the reporting aggregations the system uses.',
    'Employees can read only their own personal data; managers are restricted to their department and direct reports.',
  ]],
];
let n = 0;
nfr.forEach(([attr, items]) => {
  nfrRows.push([
    { t: attr, b: true, valign: 'center' },
    { paras: items.map((it) => [run(String(++n) + '. ', { b: true, sz: 19 }), run(it, { sz: 19 })]) , line: 260 },
  ]);
});
P(table(nfrRows, [2100, 7538], { header: true, sz: 19 }));

P(h2('3.4. List of Optional Functional Units'));
[
  'Real-time transport: replace polling with WebSocket push for chat and notification badges if time allows.',
  'Two-factor authentication for administrator and HR accounts.',
  'Expense reimbursement requests with the same routed approval workflow used by leave.',
  'A holiday calendar module that feeds the leave and coverage calculations instead of weekend rules alone.',
  'QR-code clock-in at an office entrance, opening the clock-in page directly on a phone browser.',
].forEach((s) => P(bullet([run(s, { sz: 24 })])));

// ===== 4. PROJECT MANAGEMENT ===========================================
P(h1('4. Project Management and Specifications'));

P(h2('4.1. Detailed 32-Week Gantt Chart Breakdown'));
P(
  body(
    'The project is planned across two semesters and eight months. Each month is a delivery block of four weeks, and each block ends with a reviewable milestone. The schedule below is the plan against which progress is reported to the supervisor.'
  )
);
P(txt('2-Semester (8-Month) FYP Development Schedule', { b: true, sz: 22 }, { before: 160, after: 90 }));
P(
  txt('Semester-1 (Documentation & Frontend UI & Base Backend)', { b: true, sz: 22 }, {
    before: 140,
    after: 100,
  })
);
P(
  table(
    [
      ['Month', 'Weeks', 'Major Deliverables & Key Activities', 'Milestones'],
      ['Month 1', 'W1 – W4', 'Project proposal and scope definition; software requirement specification; high-level architecture and data model diagrams.', 'Proposal Sign-Off'],
      ['Month 2', 'W5 – W8', 'Interface wireframes and design system; role dashboard layouts; navigation, routing and theme for all four roles.', 'UI/UX Baseline'],
      ['Month 3', 'W9 – W12', 'MongoDB schemas and Mongoose models; REST route table; JWT authentication and role middleware; seed data and boot maintenance.', 'Database and Auth Ready'],
      ['Month 4', 'W13 – W16', 'Attendance and clock-in engine; leave and work-from-home workflows; correction requests; FYP-1 report and mid-project defence.', 'FYP-1 Defence'],
    ],
    [1300, 1300, 5238, 1800],
    { header: true, sz: 19 }
  )
);

P(
  txt('Semester-2 (Remaining Backend, Business Rules and Integration)', { b: true, sz: 22 }, {
    before: 160,
    after: 100,
  })
);
P(
  table(
    [
      ['Month', 'Weeks', 'Major Deliverables & Key Activities', 'Milestones'],
      ['Month 5', 'W17 – W20', 'Payroll engine and PDF pay slips; working-hours policy; asset inventory and custody; email outbox and notifications.', 'Core HR Engine'],
      ['Month 6', 'W21 – W24', 'Task assignment with the recommendation score; teams; coverage planner; appraisals, complaints and recruitment.', 'Business Rules Engine'],
      ['Month 7', 'W25 – W28', 'Dashboards and analytics; generated progress reports; chat; audit logging; end-to-end frontend and backend integration.', 'System Integrated'],
      ['Month 8', 'W29 – W32', 'Integration and user acceptance testing; security review; performance polish; documentation; deployment preparation and final defence.', 'Final FYP-2 Viva'],
    ],
    [1300, 1300, 5238, 1800],
    { header: true, sz: 19 }
  )
);

P(h2('4.2. Hardware & Software Specifications'));
P(
  table(
    [
      ['Category', 'Environment Specifications'],
      ['Development Environment', 'Processor: dual-core 2.0 GHz or faster. RAM: 8 GB minimum. Storage: 20 GB free disk space. Operating system: Windows 10/11 or Linux.'],
      [
        'Tools & Technologies',
        {
          paras: [
            [run('Frontend: ', { b: true, sz: 19 }), run('React 18, Vite 6, React Router, Recharts for charts, HTML5, CSS3 and modern JavaScript; responsive layout with light and dark themes.', { sz: 19 })],
            [run('Backend: ', { b: true, sz: 19 }), run('Node.js with Express 4, Mongoose 8, JSON Web Tokens, bcryptjs, multer for uploads, PDFKit for pay slips and Nodemailer for email.', { sz: 19 })],
            [run('Database: ', { b: true, sz: 19 }), run('MongoDB through mongodb-memory-server with a fixed on-disk data directory, or an external MongoDB connection string when one is supplied.', { sz: 19 })],
            [run('Security: ', { b: true, sz: 19 }), run('httpOnly JWT cookie authentication, bcryptjs password hashing, role middleware, record-level scoping and an audit log for privileged actions.', { sz: 19 })],
            [run('Documents and Email: ', { b: true, sz: 19 }), run('PDFKit renders A4 pay slips; Nodemailer sends transactional email over SMTP, with an in-application outbox when SMTP is not configured.', { sz: 19 })],
            [run('Deployment and Demonstration: ', { b: true, sz: 19 }), run('Local development servers on ports 5173 and 5000; optional Cloudflare tunnel for demonstration from any device; production build served by Express.', { sz: 19 })],
            [run('IDE and Version Control: ', { b: true, sz: 19 }), run('Visual Studio Code and Git with GitHub for source control and collaboration.', { sz: 19 })],
          ],
          line: 260,
        },
      ],
    ],
    [2300, 7338],
    { header: true, sz: 19 }
  )
);

// ── package ──────────────────────────────────────────────────────────────
const documentXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<w:body>${parts.join('')}` +
  `<w:sectPr><w:headerReference w:type="default" r:id="rId3"/>` +
  `<w:pgSz w:w="11906" w:h="16838"/>` +
  `<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>` +
  `<w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>` +
  `</w:body></w:document>`;

const stylesXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:docDefaults><w:rPrDefault><w:rPr>` +
  `<w:rFonts w:ascii="${BODY}" w:hAnsi="${BODY}" w:cs="${BODY}"/>` +
  `<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>` +
  `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault>` +
  `</w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>` +
  `<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="160" w:line="300" w:lineRule="auto"/>` +
  `<w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>` +
  `<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="260" w:after="100" w:line="300" w:lineRule="auto"/>` +
  `<w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="25"/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/>` +
  `<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/>` +
  `<w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="24"/></w:rPr></w:style>` +
  `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/>` +
  `<w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>` +
  `<w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
  `</w:styles>`;

const headerXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:p><w:pPr><w:tabs><w:tab w:val="center" w:pos="${Math.round(CONTENT_W / 2)}"/>` +
  `<w:tab w:val="right" w:pos="${CONTENT_W}"/></w:tabs>` +
  `<w:spacing w:after="0"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${RULE}"/></w:pBdr></w:pPr>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>EMS</w:t></w:r><w:r><w:tab/></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>Proposal</w:t></w:r><w:r><w:tab/></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r>` +
  `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
  `</w:p></w:hdr>`;

const contentTypes =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
  `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
  `<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>` +
  `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
  `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
  `</Types>`;

const rootRels =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/package/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
  `</Relationships>`;

const docRels =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>` +
  `</Relationships>`;

const coreXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
  `xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ` +
  `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
  `<dc:title>Employee Management System (EMS) — Final Year Project Proposal</dc:title>` +
  `<dc:creator>Abdul Manan, Hussnain Sarwar</dc:creator>` +
  `<cp:lastModifiedBy>Abdul Manan</cp:lastModifiedBy>` +
  `<dcterms:created xsi:type="dcterms:W3CDTF">2026-11-23T00:00:00Z</dcterms:created>` +
  `<dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-23T00:00:00Z</dcterms:modified>` +
  `</cp:coreProperties>`;

const appXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
  `<Application>Microsoft Office Word</Application><Company>University of the Punjab</Company></Properties>`;

(async () => {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypes);
  zip.folder('_rels').file('.rels', rootRels);
  zip.folder('docProps').file('core.xml', coreXml);
  zip.folder('docProps').file('app.xml', appXml);
  const word = zip.folder('word');
  word.file('document.xml', documentXml);
  word.file('styles.xml', stylesXml);
  word.file('header1.xml', headerXml);
  word.folder('_rels').file('document.xml.rels', docRels);
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const out = path.join('fyp-proposal', 'EMS-FYP-Proposal.docx');
  fs.writeFileSync(out, buf);
  console.log('written ' + out + ' — ' + buf.length + ' bytes');
})();
