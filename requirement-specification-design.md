# Employee Management System (EMS)

## Requirement Specification & Design

**Final Year Project — Deliverable 2**

BSCSF20##  |  [Affiliated College Name], University of the Punjab, Lahore

**Project Title:** Employee Management System (EMS)

**Team Members:** [Member 1] (BSCSF20##)  ·  [Member 2] (BSCSF20##)  ·  [Member 3] (BSCSF20##)

**Supervisor:** [Supervisor Name]

**Department of Computer Science**

**Session 2022 – 2026  |  Submitted: 3 November 2026**

---

## 1. Analysis Phase Use Case Diagram

An analysis-level use case diagram refines the high-level model produced in Deliverable 1. Where the high-level diagram answered *what* the system does, this diagram answers *how each high-level use case is carried out*: every high-level use case is broken into the smaller interactions the system must perform to complete it, and the shared parts are factored out so that they are described once instead of seventeen times.

Two relationships carry that information:

- **«include»** — the base use case always executes the included behaviour, and several base use cases reuse it. In EMS the reused behaviour is authentication and role checking, attendance arithmetic, leave-balance checking, pay-slip rendering, notification fan-out, audit logging and metrics aggregation.
- **«extend»** — the extending use case runs only when its own condition holds, and the base use case completes correctly without it. Password reset, bulk import, overtime adjustment and log export are all optional branches of an otherwise complete base flow.

Because EMS is a role-driven system, the same functional area appears with different depth for different actors: an employee clocks in and reads a pay slip, while HR generates the pay slip and the administrator configures the rules that make the arithmetic correct. The two figures below therefore split the model by actor group rather than by module, which keeps each diagram readable while still showing every one of the seventeen high-level use cases from Deliverable 1.

### 1.1 Actors

| Actor | Kind | Description | Depth of access |
|---|---|---|---|
| Employee | Primary, human | Any staff member with an employee record: engineering, HR staff, finance, marketing, operations or sales. | Own attendance, own leave, own tasks, own pay slips, own profile, chat, notifications |
| Manager | Primary, human | An employee who additionally leads one or more teams and has a reporting line to other employees. | Team management, task assignment, team metrics, first-stage acknowledgement of team leave and WFH requests (HR or an administrator gives the final decision), appraisal scheduling for the team |
| HR Officer | Primary, human | HR staff who maintain employee records and administer attendance, leave and payroll. | Employee records, final leave/WFH decisions, payroll generation, announcements, attendance corrections |
| Administrator | Primary, human | System owner with full configuration rights. | Users and roles, attendance policy, final leave/WFH decisions, asset assignment, audit logs, dashboard statistics |
| Notification Service | Secondary, system | Fan-out component that writes in-app notifications and captures e-mail in the outbox. | Included by leave, task, payroll, WFH and announcement flows |

### 1.2 Analysis-level use case catalogue

| ID | Use case | Primary actor | Supporting actor | Relationships |
|---|---|---|---|---|
| UC1 | Authenticate and access role-based dashboard | All actors | — | includes *Validate session and role*; extended by *Reset password* |
| UC2 | Manage attendance (clock in and clock out) | Employee | Working-hours policy | includes *Calculate working minutes* |
| UC3 | Submit and track leave requests | Employee | Manager, HR Officer, Administrator | includes *Check leave balance*, *Send notification*; two-stage decision (manager acknowledgement, then HR/admin final) |
| UC4 | Request work from home | Employee | Manager, HR Officer, Administrator | extends the attendance record with a WFH day; two-stage decision (manager acknowledgement, then HR/admin final) |
| UC5 | View and update task and progress | Employee | Manager | — |
| UC6 | View and download pay slips | Employee | Payroll | includes *Generate pay-slip PDF* |
| UC7 | Manage teams | Manager | — | — |
| UC8 | Assign task to team member | Manager | Notification Service | includes *Send notification* |
| UC9 | Review team member performance | Manager | Metrics aggregator | includes *Calculate attendance metrics* |
| UC10 | Submit self-appraisal | Employee | Manager | — |
| UC11 | Manage employee records | HR Officer | Administrator | includes *Validate session and role*; extended by *Bulk import employees* |
| UC12 | Administer attendance and leave requests | HR Officer | Notification Service | includes *Recalculate leave balance*, *Send notification* |
| UC13 | Generate payroll and pay slips | HR Officer | Pay-slip PDF builder | includes *Overtime adjustment*, *Generate pay-slip PDF*, *Write audit entry* |
| UC14 | Manage assets and assignments | Administrator | — | — |
| UC15 | Configure attendance rules | HR Officer | — | includes *Write audit entry* |
| UC16 | Manage users, roles and account status | Administrator | — | includes *Validate session and role*, *Write audit entry* |
| UC17 | View system activity and audit logs | Administrator | — | extended by *Export or print logs* |

### 1.3 Employee and manager view

![Figure 1 — Analysis-level use case diagram for the employee and manager actors, showing «include» and «extend» relationships](docs/deliverable2/png/uc-analysis-1.png)

The employee column carries the self-service spine of the product. Everything an employee does funnels through *Validate session and role* (UC1), which is why that sub-flow is drawn once and included seven times rather than repeated inside each ellipse. The manager column adds the supervisory depth: teams, assignment and performance review. Leave and WFH share one approval path because both are requests for time away from the office: the request is sent to the employee's reporting manager, HR and the administrator at the same time, the manager acknowledges it (stage 1), and HR or an administrator gives the final decision (stage 2). A manager approval therefore forwards the request and is never final; a manager rejection ends it. That two-stage rule is visible in the model as a separate manager-approval record on each request and is enforced in the controllers, not merely hidden in the interface.

### 1.4 HR and administrator view

![Figure 2 — Analysis-level use case diagram for the HR officer and administrator actors](docs/deliverable2/png/uc-analysis-2.png)

This half of the model is where the business rules live. *Generate payroll* (UC13) is the densest use case in the system: it includes the overtime adjustment, the pay-slip renderer and the audit writer, and it is extended by bulk operations that HR runs at period close. *Configure attendance rules* (UC15) is drawn as a use case of its own rather than a sub-flow because the policy document is a single administrative object, not a step inside another flow — it is *read* by the attendance and payroll arithmetic but *written* only here.

### 1.5 «include» relationships

| Included sub-flow | Included by | Why it is shared |
|---|---|---|
| Validate session and role | UC1, UC11, UC13, UC16 | Every privileged route runs the same two middleware handlers; factoring it out removes seventeen duplicate descriptions |
| Calculate working minutes | UC2 | Late minutes and overtime derive from one policy object, not from the caller |
| Check leave balance | UC3 | Balance validation is identical for annual, sick, casual and unpaid leave |
| Generate pay-slip PDF | UC6, UC13 | The employee download and the HR generation path share one renderer, so the PDF is byte-identical |
| Send notification | UC3, UC8, UC12, UC18 | One fan-out component serves leave, task, payroll and announcement events |
| Calculate attendance metrics | UC9 | Present, late, absent and overtime counts are computed once and reused by progress reports and appraisals |
| Write audit entry | UC13, UC15, UC16 | Every privileged mutation produces the same audit record shape |
| Recalculate leave balance | UC12 | Approving or rejecting leave must adjust the employee balance in the same step |

### 1.6 «extend» relationships

| Extension | Extends | Condition under which it runs |
|---|---|---|
| Reset password | UC1 Authenticate | The user cannot authenticate and requests a reset link by e-mail |
| Bulk import employees | UC11 Manage employee records | HR has a spreadsheet of new hires instead of entering them one at a time |
| Overtime adjustment | UC13 Generate payroll | Recorded overtime exceeds the standard month and must be approved before it is paid |
| Export or print logs | UC17 View audit logs | The administrator needs an offline copy for an audit review |

### 1.7 Traceability to Deliverable 1

Every high-level use case from Deliverable 1 maps one-to-one onto an analysis-level base use case (UC1 – UC17). No new functionality was introduced in this phase; the only additions are the eight included sub-flows and four extensions above, which the high-level model had left implicit. Sections 3 and 5 continue the same numbering, so a grader can follow UC6 from the use case catalogue to SD-06 to the `Payroll` entity in the ERD.

## 2. Domain Model

The domain model describes the problem space in the vocabulary of the business, not of the database. It was derived by taking the nouns of the seventeen use cases — employee, team, attendance record, leave request, pay slip, task, progress report, appraisal, complaint, notification, message, audit entry, working-hours policy — and keeping only those that have identity, state and behaviour over time.

Attributes are written at business level (`Money`, `Date`, `Status`) rather than as storage types; persistence types appear later in Section 4. Deliberate omissions: no `_id`, no timestamps, no array-of-ObjectId notation, and no derived fields such as *netSalary* — those are implementation detail and would blur the conceptual view.

### 2.1 Conceptual classes

| Conceptual class | Attributes | Responsibility |
|---|---|---|
| User | email, passwordHash, role, isActive, lastLoginAt | Identity and authorisation. A user *is not* an employee: an administrator may exist without an employee record. |
| Employee | employeeCode, fullName, department, designation, baseSalary, joiningDate, reportingManager | The employment relationship: who works here, in what role, reporting to whom, at what base pay. |
| Team | name, lead, members | A manager-defined group used for assignment and review. Independent of the reporting line. |
| AttendanceRecord | date, clockIn, clockOut, status, minutesWorked, minutesLate, overtimeMinutes | One working day for one employee. |
| WfhRequest | date, reason, status, managerApproval, decidedBy | A request to work remotely on a specific future day, with the manager's acknowledgement and the final HR/admin decision recorded separately. |
| LeaveRequest | type, fromDate, toDate, days, reason, status, managerApproval, approver | A request to be absent, the manager's acknowledgement (stage 1) and its final HR/admin decision (stage 2). |
| WorkingHoursPolicy | officeStartTime, officeEndTime, lateThreshold, standardHours | The single office policy that defines lateness and overtime. |
| Payroll | period, baseSalary, components, grossSalary, totalDeductions, netSalary, pdfUrl | One pay slip for one employee for one month. |
| Task | title, description, assignedTo, assignedBy, status, priority, dueDate | A unit of work given to an employee. |
| ProgressReport | period, metrics, summary, highlights, concerns, source | A monthly assessment of one employee, generated from live data. |
| AppraisalRequest | report, status, selfAssessment, requestedMeetingDate, approverNotes | An employee's request for an appraisal meeting, anchored to a progress report. |
| Complaint | category, confidential, title, description, status | A grievance, optionally hidden from line managers. |
| Notification | recipient, title, body, type, link, isRead | A single in-app message for one user. |
| Message | conversationId, sender, text, readBy | One chat message in the general channel or a direct conversation. |
| AuditEntry | actor, action, target, details, ip | An immutable record of a privileged action. |

### 2.2 Identity and time

![Figure 3 — Domain model: identity, employment, teams and time tracking](docs/deliverable2/png/domain-1.png)

The split between `User` and `Employee` is the most important modelling decision in the system. Authentication needs an e-mail, a hash and a role; employment needs a code, a department, a manager and a salary. Merging them would force every administrator account to carry a salary and every employee to carry a password policy. The association is therefore one user to zero-or-one employee, which is exactly why the code applies a unique *sparse* index on `Employee.user` — the field may be absent, but must never repeat.

`AttendanceRecord` and `WfhRequest` are associated zero-or-one to zero-or-one: an attendance row exists for every working day, but only days with a WFH request point at one. `WorkingHoursPolicy` is a single object read by every attendance calculation, which is why it carries no owner attribute at all.

### 2.3 Work, performance and governance

![Figure 4 — Domain model: tasks, progress reports, appraisals and complaints](docs/deliverable2/png/domain-2.png)

A `ProgressReport` is a snapshot, not a live view: it stores the eight metrics it computed, so a report read in December still shows what November looked like after the attendance records changed. `AppraisalRequest` points at one report — the evidence for the meeting — and a `Complaint` may optionally cite a report as context. Both carry a denormalised employee name and code, because HR lists must remain readable after a record is renamed or archived.

The dashed association from `Task` to `ProgressReport` is labelled *aggregated*: tasks are not owned by a report, they are counted into its metrics.

### 2.4 Pay and communication

![Figure 5 — Domain model: pay slips, notifications, messages and audit entries](docs/deliverable2/png/domain-3.png)

`Payroll` is deliberately immutable once generated: the figures are copied in, not recalculated on read, so a pay slip issued in September cannot change when October's attendance is edited. `Notification`, `Message` and `AuditEntry` all hang off `User` rather than `Employee`, because each of them can address an account that has no employment record. The e-mail outbox is not modelled as a domain class: it is an infrastructure concern with no business behaviour, and appears only in the ERD as `emails`.

## 3. Sequence Diagrams for Each High-Level Use Case

Each diagram below traces one high-level use case through the running system. The participants are always drawn in the same order, from the outside in, so the diagrams can be read side by side:

| Stereotype | Meaning in this system | Example |
|---|---|---|
| «boundary» | A React page the user is looking at | LoginPage, MyLeavesPage, PayrollPage |
| «façade» | The single API client that wraps fetch, cookies and error mapping | frontend/src/lib/api.js |
| «control» | An Express router or a controller that owns the use case | ExpressRouter, LeaveController |
| «entity» | A Mongoose model that enforces the schema | User, Leave, Payroll |
| «service» | A module-scoped collaborator with no HTTP knowledge | PayrollService, PayslipBuilder, MetricsAggregator |
| «database» | The MongoDB instance | MongoDB |

Solid arrows are calls; dashed arrows are returns. Message numbers follow execution order, and a self-arrow marks work the object does on its own — password comparison, an authorisation check, a balance recalculation.

### 3.1 SD-01 — Authenticate and access the role-based dashboard

The employee submits credentials to the boundary page, which hands them to the façade and then to `POST /api/auth/login`. The controller looks the account up by e-mail, compares the submitted password against the bcrypt hash, and issues a JWT inside an httpOnly cookie. The response carries the role, and the boundary redirects to the dashboard for that role. No token is ever written to `localStorage`.

![Figure 6 — SD-01: authentication and role-based redirection](docs/deliverable2/png/seq-01.png)

**Design note.** Authorisation is re-derived on every subsequent request, not trusted from the cookie payload: `protect` reloads the user document and rejects the request if `isActive` has since been set to false. That single decision is what makes account deactivation take effect immediately, without a session store.

### 3.2 SD-02 — Manage attendance (clock in and clock out)

Clock-in reads the working-hours policy to decide whether the arrival counts as present or late, computes the minutes late against the grace threshold, and upserts one record for the employee for today.

![Figure 7 — SD-02: clock-in, policy lookup and late-minute calculation](docs/deliverable2/png/seq-02.png)

**Design note.** The upsert is safe because `attendances` carries a unique compound index on (employee, date). A double-click or a retried request cannot create two rows for the same day; it simply rewrites the same document.

### 3.3 SD-03 — Submit and track leave requests

The employee submits a leave form; the controller loads the employee record, checks the requested type against the stored balance, creates the request as *pending*, and sends it to the reporting manager, every active HR user and the administrator at the same time.

![Figure 8 — SD-03: leave application and notification](docs/deliverable2/png/seq-03.png)

**Design note.** Balance is checked at submission and consumed only at final approval. Checking twice is intentional: a request that was valid on Friday may be stale by the time HR opens it on Monday, so the approval path re-validates before it decrements.

**Two-stage note.** The manager's acknowledgement is stored in `managerApproval` and does not change `status`: the request remains *pending* and appears to HR and the administrator as "manager approved, awaiting final decision". Only the final HR/admin approval writes the balance and the attendance rows, so a manager approval can never be mistaken for the decision. A manager rejection, by contrast, ends the request immediately.

### 3.4 SD-04 — View and update task and progress

Moving a card to *Done* calls `PUT /api/tasks/:id/status`. The controller loads the task, confirms that the caller is either the assignee or the assigner, and only then writes the new status and the completion timestamp.

![Figure 9 — SD-04: task status transition with an ownership check](docs/deliverable2/png/seq-04.png)

**Design note.** The ownership check sits in the controller rather than in the model, because the rule needs both the task document and the authenticated user. Putting it in a Mongoose middleware would have hidden the rule from the reader of the route.

### 3.5 SD-05 — View and edit permitted profile information

An employee edits personal details and attaches documents. The controller applies a field whitelist before writing, and the router accepts the upload through multer with a 5 MB limit and a MIME filter for PDF, JPEG, PNG and Word files.

![Figure 10 — SD-05: profile update with a field whitelist and document upload](docs/deliverable2/png/seq-05.png)

**Design note.** Self-service editing deliberately cannot touch `role`, `department`, `baseSalary` or `status`. Without the whitelist, a crafted `PUT` body would let an employee promote themselves; with it, the same request silently ignores the forbidden keys.

### 3.6 SD-06 — View and download pay slips

The employee opens the pay-slip page, which lists the payroll records for that employee sorted by period, each carrying a `pdfUrl`. Opening a slip fetches the generated PDF from the static `/uploads` mount.

![Figure 11 — SD-06: pay-slip history and PDF retrieval](docs/deliverable2/png/seq-06.png)

**Design note.** The list is scoped by `req.user.employee` on the server, never by an id supplied by the client. The PDF URL is only returned inside a document the caller already owns, so the static mount never becomes an enumeration surface.

### 3.7 SD-07 — Manage teams and assign tasks

A manager creates a team, naming a lead and members, then assigns work to individuals. Team creation is checked against the manager, HR and administrator roles; task creation records both the assignee and the assigner.

![Figure 12 — SD-07: team creation followed by task assignment](docs/deliverable2/png/seq-07.png)

**Design note.** `teams` carries a unique compound index on (lead, name), which stops a manager creating two teams with the same name while still allowing different managers to reuse a common name like "Backend".

### 3.8 SD-08 — Review team member performance and progress

For each team member the controller runs the metrics aggregator over the month's attendance, leave, tasks and payroll, then merges the result with the most recent stored progress reports.

![Figure 13 — SD-08: live metrics aggregation and stored report retrieval](docs/deliverable2/png/seq-08.png)

**Design note.** The aggregator is called once per employee rather than once for the whole team. That is a deliberate N+1 trade: the alternative is a single aggregation pipeline, which would be faster but would duplicate the metric definitions that the report generator already owns.

### 3.9 SD-09 — Manage employee records

HR submits a new employee. The controller checks that the employee code is unique, creates the employee record, creates the linked user account with a temporary password, and writes an audit entry.

![Figure 14 — SD-09: employee and account creation with audit trail](docs/deliverable2/png/seq-09.png)

**Design note.** The two writes are not wrapped in a transaction, because the deployment target is a standalone MongoDB without replica-set transactions. The ordering is chosen so a partial failure leaves an employee without an account — recoverable by HR — rather than an account with no employee, which would break every ownership check downstream.

### 3.10 SD-10 — Administer attendance and leave requests

An HR officer or administrator opens a pending request and gives the final decision with an optional note. The controller records the decision, decrements the employee's balance for that leave type, marks the days in attendance, notifies the employee and the reporting manager, and writes an audit entry showing that the manager stage was (or was not) completed.

![Figure 15 — SD-10: leave decision, balance adjustment and notification](docs/deliverable2/png/seq-10.png)

**Design note.** The same endpoint serves both stages, so the rule cannot live in the route table. The controller recognises the requester's reporting manager and records only a stage-1 acknowledgement — leaving the request pending, notifying HR/admin, and returning without touching balance or attendance. The final branch, which sets the overall status and applies the side effects, is reserved for HR and the administrator. The stage is re-derived on the server, so a manager cannot finalise a request by calling the endpoint directly.

### 3.11 SD-11 — Calculate payroll and generate pay slips

HR triggers payroll for a period. The service computes each employee's gross, deductions and net from base salary, paid and unpaid leave days, and recorded overtime; the controller upserts one payroll document per employee, renders a PDF, and stores its URL.

![Figure 16 — SD-11: payroll computation, persistence and pay-slip rendering](docs/deliverable2/png/seq-11.png)

**Design note.** Payroll is idempotent per (employee, period): re-running the generator for a month corrects the existing documents instead of duplicating them, and the unique index enforces that even if two HR users press the button at the same moment.

### 3.12 SD-12 — Manage assets and assignments

The administrator assigns a laptop, phone or access card to an employee. The asset is pushed into the employee's embedded `assets` array and the assignment is audited.

![Figure 17 — SD-12: asset assignment recorded on the employee document](docs/deliverable2/png/seq-12.png)

**Design note.** Assets are embedded rather than a separate collection because they are only ever read together with the employee, are bounded in number, and never queried on their own. The audit entry is what provides history: the array shows what is held now, the log shows what was handed over and when.

### 3.13 SD-13 — Configure attendance rules

The administrator changes office start and end times, the late threshold and the standard working day. The single policy document is updated and the change is audited.

![Figure 18 — SD-13: attendance policy update](docs/deliverable2/png/seq-13.png)

**Design note.** The policy is a singleton: every read uses `findOne`, and the update creates the document if it does not yet exist. Because lateness is stored per attendance record at clock-in time, a policy change is not retroactive — yesterday's records keep the verdict they were given.

### 3.14 SD-14 — Manage users, roles and account statuses

The administrator changes a role or toggles an account. The controller updates the user document, writes an audit entry, and returns the updated account.

![Figure 19 — SD-14: role and status administration](docs/deliverable2/png/seq-14.png)

**Design note.** Both actions are administrator-only, and the guard is the difference between an HR officer who can maintain records and an administrator who can grant power. Because `protect` reloads the user on every request, a deactivated account loses access on its very next call.

### 3.15 SD-15 — View system activity and audit logs

The administrator pages through the audit log, newest first, fifty entries at a time.

![Figure 20 — SD-15: paginated audit-log retrieval](docs/deliverable2/png/seq-15.png)

**Design note.** The log is append-only from the application's point of view: no route updates or deletes an entry. That is what makes it evidence rather than just another table, and it is why the collection is indexed on `createdAt` descending.

### 3.16 SD-16 — Receive and view notifications

The top bar renders the unread count and marks individual items as read when they are opened. Each signed-in browser holds one Socket.io connection authenticated by the same session cookie; `notify` and `notifyMany` push to the recipient's room, so a new notification updates the badge immediately. A fifteen-second poll remains behind the socket as a fallback while the tab is visible.

![Figure 21 — SD-16: notification delivery and read-state update](docs/deliverable2/png/seq-16.png)

**Design note.** The socket is the delivery path and the stored notification is the record. One persistent connection per user lets the server address a browser directly instead of answering repeated polls, and the fifteen-second poll stays behind it so a dropped connection degrades to a delay rather than a lost notification. The server keeps the default in-memory adapter, so more than one API instance would need a shared adapter.

### 3.17 SD-17 — Send and view chat messages

Opening a conversation loads its messages; sending text appends a new message, and the server pushes it over Socket.io to the other participant's room — or broadcasts it for `general` — so an open thread updates without a reload. `conversationId` is either `general` for the shared channel or a canonical identifier built from the two sorted user ids for a direct conversation.

![Figure 22 — SD-17: conversation load and message send](docs/deliverable2/png/seq-17.png)

**Design note.** The canonical id is derived on the server from the authenticated user and the requested peer, so a client cannot invent a conversation between two other people. The index on (conversationId, createdAt) makes the thread read a single range scan.

## 4. Data Model Using Entity-Relationship Diagram (ERD)

The persistence model is sixteen MongoDB collections. Because MongoDB has no foreign-key constraint, every relationship drawn below is enforced in application code, and where a rule can be expressed as an index it is: uniqueness of one attendance row per employee per day, one pay slip per employee per period, one team name per lead, and one account per e-mail address.

### 4.1 Collection inventory

| Collection | Purpose | Key fields | Constraints and indexes |
|---|---|---|---|
| users | Authentication and role | email, passwordHash, role, employee, isActive | unique email |
| employees | Employment record | employeeCode, fullName, department, baseSalary, leaveBalances | unique employeeCode; unique sparse user |
| teams | Manager-defined groups | name, lead, members, createdBy | unique (lead, name) |
| attendances | One row per employee per day | employee, date, clockIn, clockOut, status, minutesLate | unique (employee, date) |
| wfhrequests | Remote-work requests | employee, date, reason, status, managerApproval, decidedBy | (employee, date, status) |
| leaves | Leave requests and decisions | employee, type, fromDate, toDate, days, status, managerApproval, approver | (employee, status); (status) |
| payrolls | Monthly pay slips | employee, period, grossSalary, netSalary, components, pdfUrl | unique (employee, period) |
| workinghours | Office policy singleton | officeStartTime, officeEndTime, lateThresholdMinutes, standardHoursMinutes | single document |
| tasks | Work assignments | title, assignedTo, assignedBy, status, priority, dueDate | (assignedTo, status); (assignedBy) |
| progressreports | Monthly assessment snapshot | employee, period, metrics, summary, source, sharedTo | (employee, createdAt) |
| appraisalrequests | Appraisal meetings | employee, report, status, selfAssessment | (employee, createdAt); (status) |
| complaints | Grievances | employee, category, confidential, status | (employee, createdAt); (status) |
| notifications | In-app messages | recipient, title, type, isRead, link | (recipient, isRead) |
| messages | Chat | conversationId, sender, text, readBy | (conversationId, createdAt) |
| auditlogs | Immutable action log | actor, actorName, action, target, details, ip | (createdAt) |
| emails | Outbox for captured mail | to, subject, body, status, provider | none |

### 4.2 Identity and organisation

![Figure 23 — ERD for users, employees and teams](docs/deliverable2/png/erd-1.png)

`users.employee` is the only reference that is optional *and* unique: the sparse index allows administrator accounts to exist without an employee record while still preventing two accounts from claiming the same employee. `employees` embeds four structures that are always read with the parent — `leaveBalances`, `documents`, `assets` and `emergencyContact` — which is why they appear as single rows in the entity box rather than as separate tables.

### 4.3 Attendance, leave and payroll

![Figure 24 — ERD for attendance, work-from-home, leave and payroll](docs/deliverable2/png/erd-2.png)

The dashed edges are derived, not referential: attendance feeds payroll because present, absent and overtime minutes become money; the working-hours policy feeds attendance because it decides what counts as late. `leaves` has no drawn connector inside this figure — it references `employees._id` like its neighbours — and its unpaid days are the second input to the payroll calculation. Both `leaves` and `wfhrequests` embed a `managerApproval` sub-document (status, manager, decidedBy, decidedAt, note), so the first-stage acknowledgement is stored on the request itself and is readable by HR and the administrator without a second query; `approver`/`decidedBy` on the same document records the final HR/admin decision.

### 4.4 Work, performance and governance

![Figure 25 — ERD for tasks, progress reports, appraisals and complaints](docs/deliverable2/png/erd-3.png)

`progressreports.metrics` is an embedded sub-document of exactly eight counters, so a report can be read without touching four other collections. `appraisalrequests.report` and `complaints.relatedReportId` both point back at a report, which is what lets HR see the evidence beside the request.

### 4.5 Communication and audit

![Figure 26 — ERD for notifications, messages, audit logs and the e-mail outbox](docs/deliverable2/png/erd-4.png)

All three of `notifications`, `messages` and `auditlogs` reference `users`, which is why the figure anchors them on the same entity. `emails` is deliberately unlinked: it is an infrastructure outbox, not a user-facing record, and it stores the HTML that was captured when no SMTP provider was configured.

### 4.6 Cardinality and participation

| Relationship | Cardinality | Participation | Enforced by |
|---|---|---|---|
| User — Employee | 1 to 0..1 | Optional on both sides | unique sparse index on employees.user |
| Employee — Attendance | 1 to 0..* | Attendance requires an employee | required ref plus unique (employee, date) |
| Employee — Leave | 1 to 0..* | Leave requires an employee | required ref |
| Employee — Payroll | 1 to 0..* | Payroll requires an employee | required ref plus unique (employee, period) |
| Employee — Team | 1 to 0..* as lead; 0..* to 0..* as member | Team requires a lead | required lead ref; members array |
| Attendance — WfhRequest | 0..1 to 0..1 | Optional both ways | nullable ref |
| ProgressReport — AppraisalRequest | 1 to 0..* | Appraisal requires a report | required report ref |
| User — Notification | 1 to 0..* | Notification requires a recipient | required ref |
| User — Message | 1 to 0..* | Message requires a sender | required ref |

### 4.7 Modelling decisions

- **Embedded where the child is bounded and always read with the parent.** Leave balances, documents, assets, payroll components, report metrics and read receipts are all embedded. None of them is queried independently, and none grows without limit.
- **Referenced where the child has its own lifecycle.** Attendance, leave, payroll, tasks and reports are separate collections because they are filtered, sorted and counted on their own.
- **Denormalised names on request documents.** Appraisal and complaint records copy `employeeName` and `employeeCode` so HR lists do not need a join per row, and so history survives a rename.
- **Dates as ISO strings where the day matters.** `attendances.date`, `leaves.fromDate` and `wfhrequests.date` are `YYYY-MM-DD` strings, which makes the unique index and the month prefix query straightforward; true instants use `Date`.
- **Uniqueness expressed as indexes, not checks.** The application validates first for a friendly message, but the index is what actually guarantees the rule under concurrency.

## 5. Design Class Diagram Using Design Patterns

The design class diagram is derived from three inputs: the domain model of Section 2 supplies the entities, the sequence diagrams of Section 3 supply the operations, and the framework supplies the layering. The system is a three-tier application — a React boundary, an Express control tier and a MongoDB persistence tier — and the diagram shows the direction of dependency rather than the direction of data flow.

### 5.1 Layered design

![Figure 27 — Design class diagram: boundary, façade, control, entity and database layers](docs/deliverable2/png/class-arch.png)

| Layer | Classes | Rule it enforces |
|---|---|---|
| Boundary | DashboardPage and the other 27 route pages | Holds view state only; never constructs a URL or touches a token |
| Façade | ApiClient | One place for fetch, cookies, JSON and error mapping |
| Control | ExpressRouter, AuthMiddleware, controllers | Every route is protected, then role-gated, then executed |
| Domain | DomainModel, PayrollService | Business rules live here and know nothing about HTTP |
| Persistence | MongoDB through Mongoose | Schema validation, indexes and referential intent |

The arrows point inwards: a boundary may call the façade, the façade may call a route, a controller may call a model or a service, and nothing points back. The controller is the only place where an HTTP request and an HTTP response meet domain logic, which is what makes the services testable without a server.

### 5.2 Patterns applied

![Figure 28 — Design class diagram: the six patterns used in the implementation](docs/deliverable2/png/class-patterns.png)

| Pattern | Diagram element | Where it lives | Why it was chosen |
|---|---|---|---|
| Layered architecture (MVC) | Router, Controller, Model | routes, controllers, models | Separates transport from rules from storage; the same controller can be reached by a test without Express |
| Chain of responsibility | protect, requireRole | middleware/auth.js | Each handler either rejects or calls `next()`; adding a rule means adding a link, not editing every route |
| Façade | ApiClient | frontend/src/lib/api.js | 28 pages share one request path, so credentials, base URL and error shape are defined once |
| Strategy | NarrativeStrategy, LocalRulesStrategy, GeminiStrategy | controllers/progressController.js | Report narration must work with no API key and improve when one exists; the caller does not branch |
| Factory | PayrollFactory, ModelRegistry | utils/payroll.js, every model file | Object creation is centralised: pay slips are built one way, and models are compiled once per process |
| Observer | NotificationService | utils/helpers.js, DataContext | A leave decision must reach the employee without the leave controller knowing who is watching |
| Singleton | DatabaseConnection | config/db.js | One connection pool per process, created at boot and shared by every model |

### 5.3 How each pattern is realised

**Chain of responsibility.** `protect` verifies the JWT, loads the user and attaches it to the request; `requireRole` compares the role against the allowed list. Both either respond with 401 or 403, or call `next()`. The route table composes them — `protect`, then `requireRole("admin","hr")` — so authorisation is declarative and visible where the route is declared.

**Façade.** Every page imports the same client. It attaches the cookie, sets the JSON content type, parses the response, and turns a non-2xx status into a thrown error with the server's message. Without it, each of the 28 pages would carry its own copy of that logic and its own bugs.

**Strategy.** `buildNarrative` produces a deterministic summary from the metrics; `askGemini` asks a model for a richer one and returns `null` on any failure. The controller uses the rule-based result as the fallback, so a missing key, a rate limit or a network error degrades the report instead of breaking it. The `source` field on the report records which strategy actually ran.

**Factory.** Payroll creation is one call — `create(employee, period)` — that assembles components, gross, deductions and net, and hands the result to the persistence layer. The second factory is the model registry: `mongoose.models.X || mongoose.model("X", schema)` guarantees one compiled model per process even when a hot reload re-imports the module.

**Observer.** `notify` and `notifyMany` write notification documents for the affected users and push the same payload to their Socket.io rooms. It is observer in the behavioural sense — subject, event, interested parties — with the socket as the transport and the notification collection as the durable record the browser reconciles against.

**Singleton.** `connectDB` runs once at boot, and Mongoose caches the connection so every model call reuses the same pool. Nothing in the codebase opens a second connection.

### 5.4 Mapping from diagram to source

| Diagram element | Source module |
|---|---|
| DashboardPage and 27 sibling pages | frontend/src/pages |
| ApiClient | frontend/src/lib/api.js |
| ExpressRouter | backend/src/routes/index.js |
| protect, requireRole | backend/src/middleware/auth.js |
| Controllers | backend/src/controllers |
| DomainModel and the 16 entities | backend/src/models |
| PayrollService, PayslipBuilder | backend/src/utils/payroll.js, backend/src/utils/payslip.js |
| NotificationService | backend/src/utils/helpers.js |
| DatabaseConnection | backend/src/config/db.js |

### 5.5 Trade-offs and known limitations

- **Single-process realtime with polling as a fallback.** Socket.io runs inside the API process with its default in-memory adapter, so notifications and chat messages are pushed immediately, but a deployment with more than one API instance would need a shared adapter. Badges still refresh every fifteen, eight and twenty seconds when a socket is down, so a dropped connection costs latency, not a notification.
- **No multi-document transactions.** The deployment target is a standalone MongoDB without a replica set, so multi-write flows are ordered to fail safely rather than rolled back.
- **Services are modules, not classes.** `PayrollService`, `PayslipBuilder` and `MetricsAggregator` appear as classes in the design diagram because they group operations, but they are implemented as exported functions. The grouping is conceptual; JavaScript does not require a class to hold it.
- **Denormalisation is intentional.** Employee names on appraisals and complaints can drift from the employee record. The trade accepted is list performance and historical readability over strict normalisation.
