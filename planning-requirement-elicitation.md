# Final Year Project – Deliverable 1
## Planning & Requirement Elicitation

**Project Title:** Employee Management System (EMS)  
**Affiliated College:** Affiliated Colleges, University of the Punjab, Lahore  
**Program:** BSCSF20## — Final Year Project  
**Phase:** Planning & Requirement Elicitation (Deliverable 1)

---

## 1. Project/Product Scope

### 1.1 Project Scope Description

The **Employee Management System (EMS)** is a web-based enterprise application that digitizes and centralizes the core HR, attendance, payroll, and team-management activities of an organization. The system serves four distinct user roles — **Employee, Manager, HR, and Admin** — and provides each role with a dashboard and feature set tailored to its responsibilities.

The project scope covers the design and implementation of:

- **Authentication and role-based access control**, so that each user logs in once and is routed to the appropriate role-based dashboard and permitted operations.
- **Employee module**, including attendance clock-in/out, leave request submission and status tracking, task/progress reporting, personal profile editing within permitted fields, and payslip viewing/download.
- **Manager module**, including team creation and member management, task assignment, and review of team member attendance, leave, work-from-home, and progress data.
- **HR module**, including employee record creation and maintenance, attendance and leave administration, payroll calculation with deductions and payslip generation, asset/accessory recording and assignment, and configurable attendance rules (work hours and grace time).
- **Admin module**, including user and role management, account status control, and system-activity auditing.
- **Shared workflows**, including in-app notifications for task assignments, leave decisions, work-from-home decisions, complaints, and other status changes, plus a chat/messaging feature for user-to-user communication.

The system is delivered as a modular backend with separate controller and model files per domain, paired with a responsive Vite-based frontend that consumes the backend through REST API calls. The data store is MongoDB, using Mongoose document schemas per module.

The project is developed as an incremental/iterative student project. Core authenticated workflows are built first, followed by role-specific modules and shared notification/chat behavior.

### 1.2 Project Deliverables

**Tangible deliverables:**

1. A working EMS web application with backend and frontend source code.
2. A MongoDB-based data model for users, employees, attendance, leave, teams, payroll/payslips, assets, work-from-home requests, notifications, chat messages, complaints, working-hours rules, and related entities.
3. Role-based dashboards and navigation for Employees, Managers, HR, and Admins.
4. Functional modules for attendance, leave, task/progress, profile, payroll/payslip, team management, employee record management, asset management, attendance rules, user/role management, notifications, and chat.
5. Audit logging for relevant system actions.
6. This Planning & Requirement Elicitation document (Deliverable 1).
7. Subsequent project deliverables as required by the FYP timeline (design, implementation, testing, and final documentation).

**Intangible deliverables:**

- Clear role-specific user experiences and navigation.
- A reusable requirement baseline that can be traced to implemented features.
- A project plan that can be monitored using CPM and Gantt-tracking methods.

### 1.3 Acceptance Criteria

The project will be considered acceptable when:

1. All four roles can authenticate and are presented with a dashboard appropriate to their role.
2. Employees can clock in/out, view attendance history, submit and track leave requests, view assigned tasks/progress, update permitted profile fields, and view/download payslips.
3. Managers can manage teams, assign tasks, and review team member attendance, leave, work-from-home, and progress information.
4. HR can create and maintain employee records, review attendance and manage leave requests, calculate payroll and generate payslips, manage assets/accessories and assignments, and configure work hours and grace time.
5. Admins can manage users, roles, and account statuses, and can review important system activity via audit logs.
6. Users receive notifications for relevant status changes and can use the chat feature to exchange messages.
7. The system prevents duplicate attendance records for the same employee and applicable period, validates leave dates, and maintains consistent payroll and approval-related records.
8. The frontend provides role-specific interfaces, validates input, and shows clear error messages.
9. The application runs and can be demonstrated during evaluation, either on a persistent database or in the configured demo mode.

### 1.4 Project Exclusions

The following are explicitly out of scope for this deliverable and the current project baseline:

1. A dedicated, separately maintained holidays/calendar rule module. Holidays are handled as attendance statuses and working-hours configuration rather than as a full holiday-management subsystem.
2. A separate general-purpose “system settings” administration panel beyond the existing user, role, working-hours, and per-module configurations.
3. External banking, tax-filing, or third-party payroll regulatory integrations beyond the internal salary calculation and payslip generation already defined.
4. Mobile native applications. The system is intended for mobile web browser access, not native iOS/Android apps.
5. Deployment to a specific production hosting platform is not a required deliverable of this planning document, although deployability to Linux/Windows/Cloud is a non-functional expectation.

---

## 2. Project Costing

Project costing is estimated using the **Constructive Cost Model (COCOMO)** as the primary technique, supported by a function-point-style view of the system's functional size. Line-of-code (LOC) estimation is mentioned for completeness but is not the main basis, because the project is a feature-rich web application whose effort is better explained by functional complexity and module count than by raw code volume alone.

### 2.1 Estimation Technique Rationale

**COCOMO** is appropriate here because:

- The project is semi-detached in character: it has some familiar, well-understood components (authentication, CRUD employee records, attendance records) and some less familiar components (role-based dashboards, payroll computation, notification workflows, chat behavior).
- COCOMO lets us express effort in terms of project size and a small set of cost drivers, which matches the way an FYP is planned and supervised.
- It gives a reproducible, explainable estimate that a supervisor can follow.

**Function Point Analysis (FPA)** is used as a supplementary sizing view because it maps naturally onto the module list: inputs, outputs, user interactions, and data files can be associated with the EMS modules.

**LOC-based estimation** is included only as a rough secondary check, since actual LOC depends heavily on framework choices, boilerplate, and code style.

### 2.2 Size Estimate

For planning purposes, the system is treated as a medium-sized student project built with a modern backend framework, a JavaScript/TypeScript frontend, and a document database.

Approximate sizing basis:

- **Backend modules:** authentication, user/role management, employee records, attendance, leave, task/progress, team management, payroll/payslip, asset management, working-hours/attendance rules, notifications, chat, complaints, work-from-home, and audit support.
- **Frontend surfaces:** role-based dashboards and role-specific feature interfaces for Employee, Manager, HR, and Admin, plus shared login and notification/chat experiences.
- **Data model:** a Mongoose schema per major domain, plus supporting utilities for payroll calculation, seeded demo data, audit logging, and notification/email behavior.

Using a COCOMO-style semi-detached interpretation for planning:

- Estimated **product size:** medium
- Estimated **effort:** modest multi-phase student effort spread across requirement, design, implementation, and testing
- Estimated **schedule:** a typical semester-long FYP timeline with phased delivery

### 2.3 Effort and Cost Categories

Project cost is dominated by effort, not by purchased software, because the stack is free/open-source for development and demonstration. The main cost categories are:

1. **Development effort** — design, coding, and integration across backend and frontend modules.
2. **Requirement and design effort** — eliciting, analyzing, and documenting requirements; producing scope, use cases, CPM, and Gantt artifacts.
3. **Testing and validation effort** — verifying role-based behavior, attendance duplication prevention, leave date validation, payroll consistency, and notification/chat behavior.
4. **Documentation effort** — preparing FYP deliverables and tracing requirements to implementation.
5. **Deployment/demo preparation effort** — ensuring the system can be run and demonstrated reliably.

Assumed financial inputs for a local student project:

- **Labor:** student developer time, supervised by an FYP supervisor.
- **Infrastructure:** development machine, local MongoDB for development, and optional cloud MongoDB for persistence if desired.
- **Software tools:** open-source development tools and any standard office/diagram tools used for planning artifacts.
- **Training/overhead:** minimal, since the project uses familiar web development technologies.

### 2.4 COCOMO Summary (Planning-Level)

For planning purposes only, the project is treated as a **semi-detached** COCOMO effort:

- **Mode:** semi-detached
- **Size basis:** functional modules + use-case complexity rather than a precise LOC count
- **Effort driver emphasis:** complexity of role-based access, payroll computation, attendance rules, and notification/chat workflows
- **Primary result:** a realistic, explainable estimate of relative effort across phases, suitable for an FYP schedule

Because exact LOC and calibration constants depend on the team, tools, and local evaluation norms, the estimate is expressed as a planning magnitude rather than a precise monetary figure. The key point is that the project is achievable within a standard FYP timeframe using the chosen stack, with the heaviest effort in module integration, role-based behavior, and validation.

### 2.5 Function Point View (Supplementary)

From a function-point perspective, the major contributors to size are:

- **Inputs:** login credentials, employee profile updates, attendance clock actions, leave requests, task/progress updates, team management actions, asset assignment actions, working-hours configuration, user/role management actions, chat messages, complaint submissions.
- **Outputs:** role-based dashboards, attendance history, leave status, payslips, team overviews, payroll results, notifications, chat message lists, audit/event views.
- **User interactions:** authentication, role-based navigation, approval/decision workflows, messaging.
- **Data files/entities:** user, employee, attendance, leave request, team, asset, payroll/payslip, progress/report, work-from-home request, notification, message, complaint, working-hours, audit-related records.

This reinforces the COCOMO conclusion: the system is medium-sized, with the largest contributors being workflow integrity, role separation, and reporting/payslip behavior.

---

## 3. Critical Path Method Analysis (CPM Analysis)

### 3.1 Activities and Duration Estimates

The following activity list is used for CPM analysis. Durations are planning estimates in working-day units and may be adjusted during project execution.

| ID | Activity | Duration (days) | Dependencies |
|----|----------|-----------------|--------------|
| A1 | Gather and finalize requirements and scope | 3 | — |
| A2 | Define roles, dashboards, and module boundaries | 2 | A1 |
| A3 | Design data model (Mongoose schemas) | 3 | A2 |
| A4 | Set up backend project, auth, and role middleware | 3 | A3 |
| A5 | Implement authentication and role-based access | 3 | A4 |
| A6 | Build Employee module: attendance, leave, profile, payslip access, task/progress view | 6 | A5 |
| A7 | Build Manager module: team management, task assignment, team review views | 4 | A5 |
| A8 | Build HR module: employee management, attendance/leave administration, payroll, assets, attendance rules | 6 | A7 |
| A9 | Build Admin module: user/role management, account status, audit review | 3 | A8 |
| A10 | Implement notifications and chat workflow storage | 4 | A6, A7 |
| A11 | Build role-based frontend dashboards and feature UI | 6 | A6, A7, A8, A9, A10 |
| A12 | Integration, validation, and role-access testing | 4 | A11 |
| A13 | Final review, documentation, and demo preparation | 3 | A12 |

### 3.2 Network Logic

The dominant dependency chain is:

A1 → A2 → A3 → A4 → A5 → A6 → A11 → A12 → A13

Management and HR work also feed frontend development:

A5 → A7 → A8 → A11  
A5 → A9 → A11  
A6, A7, A8, A9, A10 → A11

Notifications/chat (A10) can proceed in parallel with module implementation but must complete before final integration.

### 3.3 Critical Path

The **critical path** is:

**A1 → A2 → A3 → A4 → A5 → A6 → A11 → A12 → A13**

This is the longest sequence and therefore controls the project end date.

### 3.4 Slack/Float

Activities with parallel paths have positive slack relative to the critical path:

- **A7, A8** have slack as long as they do not delay A11 beyond the critical-path schedule.
- **A9** has slack for the same reason.
- **A10** has slack if it finishes early enough to support A11 and A12.
- **A1, A2, A3, A4, A5, A6, A11, A12, A13** are critical or near-critical and should be monitored closely.

### 3.5 Monitoring Implications

Because the critical path runs through requirements, backend foundation, employee module, frontend integration, testing, and finalization, extra attention should be given to:

- Confirming requirements early (A1/A2), since later changes can ripple through the critical path.
- Keeping the employee module and frontend integration on schedule, since both sit on the critical path.
- Starting notifications/chat and admin features early enough that they do not become late blockers during integration.

---

## 4. Project Plan using Gantt Chart

### 4.1 Work Breakdown Structure (WBS)

1. **Requirement & Scope**
   - 1.1 Gather functional and non-functional requirements
   - 1.2 Define role-based scope and exclusions
   - 1.3 Finalize scope statement and acceptance criteria
2. **Design**
   - 2.1 Define actor/role model
   - 2.2 Define module boundaries
   - 2.3 Design MongoDB/Mongoose data model
   - 2.4 Design backend API and role-access approach
3. **Backend Implementation**
   - 3.1 Project setup, database connection, and seeding
   - 3.2 Authentication and role middleware
   - 3.3 Employee module
   - 3.4 Manager module
   - 3.5 HR module
   - 3.6 Admin module
   - 3.7 Notifications and chat storage
4. **Frontend Implementation**
   - 4.1 Project setup and API client
   - 4.2 Login and role-based routing
   - 4.3 Role dashboards
   - 4.4 Employee, Manager, HR, and Admin feature interfaces
   - 4.5 Notification and chat interfaces
5. **Testing & Validation**
   - 5.1 Role-access and authorization checks
   - 5.2 Attendance duplication and leave validation checks
   - 5.3 Payroll and approval-consistency checks
   - 5.4 End-to-end demo validation
6. **Documentation & Delivery**
   - 6.1 Finalize FYP documentation
   - 6.2 Prepare demo flow and presentation

### 4.2 Task Dependency Table

| Task | Depends On | Notes |
|------|------------|-------|
| 1.1 → 1.2 → 1.3 | — | Foundation for all later work |
| 2.1 → 2.2 → 2.3 → 2.4 | 1.3 | Design follows scope |
| 3.1 | 2.3, 2.4 | Backend starts after data/API design |
| 3.2 | 3.1 | Auth before role-gated features |
| 3.3 | 3.2 | Employee module needs auth/roles |
| 3.4 | 3.2 | Manager module needs auth/roles |
| 3.5 | 3.4 | HR module benefits from manager/employee context |
| 3.6 | 3.5 | Admin module finalized after core modules |
| 3.7 | 3.3, 3.4 | Notifications/chat integrate with core workflows |
| 4.1 → 4.2 | 3.1, 3.2 | Frontend login/routing follows backend auth |
| 4.3 → 4.4 | 3.3, 3.4, 3.5, 3.6, 3.7 | Dashboards and feature UI need backend modules |
| 4.5 | 3.7 | Notification/chat UI needs backend support |
| 5.1 → 5.4 | 4.4, 4.5 | Testing after implementation |
| 6.1 → 6.2 | 5.4 | Documentation/demo after validation |

### 4.3 Gantt Chart (Planning Representation)

The Gantt chart can be drawn with activities on the vertical axis and time on the horizontal axis. The recommended representation is:

- **Early Start** scheduling for most tasks: begin each task as soon as its prerequisites are done.
- **Critical path tasks** highlighted so supervisors can see which delays matter most.

A feasible planning timeline, in working-day blocks, is:

- **Week 1:** 1.1, 1.2, 1.3, 2.1, 2.2
- **Week 2:** 2.3, 2.4, 3.1
- **Week 3:** 3.2, begin 3.3
- **Week 4:** 3.3, begin 3.4
- **Week 5:** 3.4, begin 3.5
- **Week 6:** 3.5, begin 3.6
- **Week 7:** 3.6, 3.7, begin 4.1/4.2
- **Week 8:** 4.3, 4.4
- **Week 9:** 4.5, continue 4.x
- **Week 10:** 5.1, 5.2, 5.3
- **Week 11:** 5.4, 6.1
- **Week 12:** 6.2, final review

The exact calendar dates should be filled in according to the actual FYP calendar and supervisor agreement. The critical path items (requirements, backend foundation, employee module, frontend integration, testing, and finalization) should be monitored most closely.

### 4.4 Milestones

| Milestone | Achievement Criteria |
|-----------|----------------------|
| M1 — Scope baseline | Requirements, scope, exclusions, and acceptance criteria finalized |
| M2 — Design baseline | Actor/role model, module boundaries, and data model defined |
| M3 — Auth complete | Login, JWT-based role access, and role-based routing working |
| M4 — Core modules complete | Employee, Manager, HR, and Admin modules implemented |
| M5 — Shared workflows complete | Notifications and chat storage implemented |
| M6 — Frontend integration complete | Role dashboards and feature UI connected to backend |
| M7 — Validation complete | Key integrity, access, and workflow checks passed |
| M8 — Delivery ready | Documentation and demo prepared for evaluation |

---

## 5. High-Level Use Case Diagram with Fully Dressed Use Case Description

### 5.1 Actors

1. **Employee** — logged-in employee user.
2. **Manager** — logged-in manager user.
3. **HR** — logged-in HR user.
4. **Admin** — logged-in administrator user.
5. **System** — automated system actions such as audit logging, notification dispatch, and demo seeding.

### 5.2 High-Level Use Cases

1. Authenticate and access role-based dashboard
2. Manage attendance (clock in/out, view history)
3. Submit and track leave requests
4. View and update task/progress
5. View and edit permitted profile information
6. View and download payslips
7. Manage teams and assign tasks
8. Review team member performance/progress data
9. Manage employee records
10. Administer attendance and leave requests
11. Calculate payroll and generate payslips
12. Manage assets/accessories and assignments
13. Configure attendance rules
14. Manage users, roles, and account statuses
15. View system activity/audit logs
16. Receive and view notifications
17. Send and view chat messages

### 5.3 Fully Dressed Use Case Descriptions

#### Use Case 1 — Authenticate and access role-based dashboard

- **Use Case Name:** Authenticate and access role-based dashboard
- **Primary Actor:** Registered User (Employee, Manager, HR, or Admin)
- **Goal in Context:** User logs in and is directed to the dashboard appropriate to their role.
- **Preconditions:** User is registered in the system with a valid role and credentials.
- **Triggers:** User opens the application and submits login credentials.
- **Main Success Scenario:**
  1. User enters email and password.
  2. System verifies credentials and role.
  3. System establishes an authenticated session.
  4. System displays the role-appropriate dashboard.
- **Extensions (Alternate Flows):**
  - 2a. Invalid credentials → System shows an error message and prompts retry.
  - 2b. Account inactive/disabled → System denies access with an appropriate message.
- **Postconditions:** User is authenticated and sees the dashboard permitted for their role.
- **Assumptions:** User has a valid account and network access to the application.

---

#### Use Case 2 — Manage attendance

- **Use Case Name:** Manage attendance
- **Primary Actor:** Employee (for own attendance); HR/Admin (for administration and corrections)
- **Goal in Context:** Employee records clock-in/out and views attendance history; authorized users can administer attendance records.
- **Preconditions:** User is authenticated and attendance rules are configured.
- **Triggers:** Employee starts or ends a workday, or an authorized user reviews/corrects attendance.
- **Main Success Scenario:**
  1. Employee requests clock-in/out.
  2. System validates the request against attendance rules and existing records.
  3. System creates or updates the attendance record.
  4. Employee views attendance history and current status.
- **Extensions (Alternate Flows):**
  - 2a. Duplicate attendance attempt for the same period → System rejects or warns according to duplicate-prevention rules.
  - 2b. HR/Admin edits attendance → Authorized user updates the record and the change is audited.
- **Postconditions:** Attendance record reflects the current state for the employee and date.
- **Assumptions:** Attendance rules such as work hours and grace time are configured.

---

#### Use Case 3 — Submit and track leave requests

- **Use Case Name:** Submit and track leave requests
- **Primary Actor:** Employee
- **Secondary Actor:** Manager (stage-1 acknowledgement), HR/Administrator (final decision)
- **Goal in Context:** Employee submits a leave request and tracks its status.
- **Preconditions:** Employee is authenticated and has leave eligibility/balance awareness as implemented.
- **Triggers:** Employee submits a leave request.
- **Main Success Scenario:**
  1. Employee enters leave type, dates, and reason.
  2. System validates dates and request details.
  3. System creates a leave request with pending status and sends it to the employee's reporting manager, HR and the administrator at the same time.
  4. Employee views request status.
  5. Reporting manager acknowledges the request; approval forwards it to HR/admin and is not final.
  6. HR or an administrator reviews the request and gives the final approval or rejection.
  7. System applies the final status (and adjusts the balance on approval) and notifies the employee.
- **Extensions (Alternate Flows):**
  - 2a. Invalid dates → System rejects the request with a clear validation message.
  - 4a. Reporting manager rejects the request → Request ends as rejected and no final approval is required.
  - 5a. Request canceled by employee before decision → Request status changes to canceled where supported.
- **Postconditions:** Leave request is recorded and its status is visible to the employee and authorized users.
- **Assumptions:** Leave request workflow and status values are defined in the system.

---

#### Use Case 4 — View and update task/progress

- **Use Case Name:** View and update task/progress
- **Primary Actor:** Employee
- **Secondary Actor:** Manager
- **Goal in Context:** Employee views assigned tasks and updates progress; manager reviews progress.
- **Preconditions:** User is authenticated; tasks/progress records exist.
- **Triggers:** Employee opens task/progress view or submits a progress update.
- **Main Success Scenario:**
  1. Employee views assigned tasks/progress items.
  2. Employee updates progress status/details.
  3. System saves the update.
  4. Manager reviews team member progress.
- **Extensions (Alternate Flows):**
  - 2a. Update fails validation → System shows an error message.
- **Postconditions:** Progress information reflects the latest valid update.
- **Assumptions:** Task/progress tracking is represented through the system’s progress reporting feature.

---

#### Use Case 5 — View and edit permitted profile information

- **Use Case Name:** View and edit permitted profile information
- **Primary Actor:** Employee
- **Goal in Context:** Employee views and updates personal information allowed by the system.
- **Preconditions:** Employee is authenticated.
- **Triggers:** Employee opens profile and edits permitted fields.
- **Main Success Scenario:**
  1. Employee views profile.
  2. Employee edits permitted fields.
  3. System validates input.
  4. System saves changes.
- **Extensions (Alternate Flows):**
  - 3a. Invalid input → System shows validation message.
- **Postconditions:** Profile reflects permitted updates.
- **Assumptions:** Some fields are editable by the employee; others are restricted.

---

#### Use Case 6 — View and download payslips

- **Use Case Name:** View and download payslips
- **Primary Actor:** Employee; HR (for generation/admin view)
- **Goal in Context:** Employee views and downloads payslips; HR generates/payroll processes payslips.
- **Preconditions:** Payroll data exists or is generated.
- **Triggers:** Employee requests payslip view/download; HR generates payslips.
- **Main Success Scenario:**
  1. Employee opens payslip section.
  2. System displays available payslips.
  3. Employee downloads/view payslip.
  4. HR calculates payroll and generates payslips as needed.
- **Extensions (Alternate Flows):**
  - 2a. No payslip available for period → System indicates unavailability.
- **Postconditions:** Payslip is accessible to the authorized employee.
- **Assumptions:** Payroll computation and payslip generation are implemented by the system.

---

#### Use Case 7 — Manage teams and assign tasks

- **Use Case Name:** Manage teams and assign tasks
- **Primary Actor:** Manager
- **Goal in Context:** Manager creates/manages teams and assigns tasks.
- **Preconditions:** Manager is authenticated and has team management permission.
- **Triggers:** Manager creates or edits a team or assigns work.
- **Main Success Scenario:**
  1. Manager creates or edits a team.
  2. Manager adds/removes members.
  3. Manager assigns tasks to team members.
  4. System records the assignment.
- **Extensions (Alternate Flows):**
  - 2a. Member not available/invalid → System shows error.
- **Postconditions:** Team membership and task assignment are updated.
- **Assumptions:** Team and task-assignment features are implemented.

---

#### Use Case 8 — Review team member performance/progress data

- **Use Case Name:** Review team member performance/progress data
- **Primary Actor:** Manager
- **Goal in Context:** Manager reviews team members’ attendance, leave, work-from-home, and progress data.
- **Preconditions:** Manager is authenticated and has team members.
- **Triggers:** Manager opens team review view.
- **Main Success Scenario:**
  1. Manager selects team or member.
  2. System displays relevant attendance, leave, work-from-home, and progress data.
  3. Manager uses the information for review/monitoring.
- **Extensions (Alternate Flows):**
  - 2a. No data available → System shows empty state.
- **Postconditions:** Manager has reviewed the requested information.
- **Assumptions:** The system provides aggregated and record-based views rather than a separate formal appraisal artifact.

---

#### Use Case 9 — Manage employee records

- **Use Case Name:** Manage employee records
- **Primary Actor:** HR
- **Goal in Context:** HR creates, views, updates, and manages employee records.
- **Preconditions:** HR is authenticated with HR permissions.
- **Triggers:** HR adds or updates an employee record.
- **Main Success Scenario:**
  1. HR opens employee management.
  2. HR creates or updates employee details.
  3. System validates and saves the record.
  4. HR views employee list and details.
- **Extensions (Alternate Flows):**
  - 3a. Duplicate or invalid data → System shows error.
- **Postconditions:** Employee record is current and consistent.
- **Assumptions:** Employee record fields and permissions are defined.

---

#### Use Case 10 — Administer attendance and leave requests

- **Use Case Name:** Administer attendance and leave requests
- **Primary Actor:** HR
- **Goal in Context:** HR reviews attendance records and manages leave requests.
- **Preconditions:** HR is authenticated with appropriate permissions.
- **Triggers:** HR reviews or takes action on attendance/leave items.
- **Main Success Scenario:**
  1. HR reviews attendance/leave records.
  2. HR updates, approves, rejects, or corrects items as permitted.
  3. System records the action and notifies relevant users.
- **Extensions (Alternate Flows):**
  - 2a. Action not permitted for current role/status → System blocks the action.
- **Postconditions:** Attendance/leave administration is updated and auditable.
- **Assumptions:** HR administration permissions are role-based.

---

#### Use Case 11 — Calculate payroll and generate payslips

- **Use Case Name:** Calculate payroll and generate payslips
- **Primary Actor:** HR
- **Goal in Context:** HR calculates salaries, applies deductions, and generates payslips.
- **Preconditions:** Attendance, leave, and salary-related data are available.
- **Triggers:** HR runs payroll calculation or generates payslips.
- **Main Success Scenario:**
  1. HR initiates payroll calculation.
  2. System computes salary based on valid data and applicable rules/overrides.
  3. System applies deductions where configured.
  4. System generates payslips.
- **Extensions (Alternate Flows):**
  - 2a. Missing or invalid data → System reports the issue for correction.
- **Postconditions:** Payroll results and payslips are produced consistently.
- **Assumptions:** Payroll logic uses system-configured rules and inputs.

---

#### Use Case 12 — Manage assets/accessories and assignments

- **Use Case Name:** Manage assets/accessories and assignments
- **Primary Actor:** HR
- **Goal in Context:** HR records company assets/accessories and assigns them to employees.
- **Preconditions:** HR is authenticated with asset management permission.
- **Triggers:** HR adds an asset or assigns it to an employee.
- **Main Success Scenario:**
  1. HR creates an asset/accessory record.
  2. HR assigns it to an employee.
  3. System updates assignment status.
- **Extensions (Alternate Flows):**
  - 2a. Asset already assigned → System indicates current assignment status.
- **Postconditions:** Asset record reflects current assignment.
- **Assumptions:** Asset management covers accessories/equipment tracking as defined in the project.

---

#### Use Case 13 — Configure attendance rules

- **Use Case Name:** Configure attendance rules
- **Primary Actor:** HR/Admin
- **Goal in Context:** Authorized user sets work hours and grace time.
- **Preconditions:** Authorized user is authenticated.
- **Triggers:** User updates attendance-rule configuration.
- **Main Success Scenario:**
  1. User opens attendance-rules configuration.
  2. User sets office start/end times and grace time.
  3. System saves configuration.
  4. Attendance behavior reflects the updated rules.
- **Extensions (Alternate Flows):**
  - 3a. Invalid values → System rejects with validation message.
- **Postconditions:** Attendance rules are updated for future use.
- **Assumptions:** Holidays are handled as attendance statuses and working-hours configuration rather than as a separate holiday-rule subsystem.

---

#### Use Case 14 — Manage users, roles, and account statuses

- **Use Case Name:** Manage users, roles, and account statuses
- **Primary Actor:** Admin
- **Goal in Context:** Admin manages user accounts, roles, and account statuses.
- **Preconditions:** Admin is authenticated with admin permissions.
- **Triggers:** Admin creates, updates, or disables accounts.
- **Main Success Scenario:**
  1. Admin opens user management.
  2. Admin creates or edits a user.
  3. Admin assigns or changes role and account status.
  4. System saves changes.
- **Extensions (Alternate Flows):**
  - 3a. Invalid role or duplicate account → System shows error.
- **Postconditions:** User, role, and status are updated.
- **Assumptions:** Role and account management are restricted to admin users.

---

#### Use Case 15 — View system activity/audit logs

- **Use Case Name:** View system activity/audit logs
- **Primary Actor:** Admin
- **Goal in Context:** Admin views important system activities and audit records.
- **Preconditions:** Admin is authenticated; audit logging is active.
- **Triggers:** Admin opens audit/log view.
- **Main Success Scenario:**
  1. Admin opens audit logs.
  2. System displays recent system activities.
  3. Admin reviews entries.
- **Extensions (Alternate Flows):**
  - 2a. No entries yet → System shows empty state.
- **Postconditions:** Admin has reviewed system activity.
- **Assumptions:** Audit logging captures relevant actions across modules.

---

#### Use Case 16 — Receive and view notifications

- **Use Case Name:** Receive and view notifications
- **Primary Actor:** All authenticated users
- **Goal in Context:** Users receive and view notifications about relevant status changes and events.
- **Preconditions:** User is authenticated.
- **Triggers:** An event occurs that generates a notification.
- **Main Success Scenario:**
  1. System generates a notification for the relevant user.
  2. User views notifications.
  3. User reads or acknowledges notifications.
- **Extensions (Alternate Flows):**
  - 1a. Email delivery is configured and available → Notification may also be sent by email; otherwise it remains in-app.
- **Postconditions:** Notification is delivered and visible to the intended user.
- **Assumptions:** Email delivery depends on SMTP configuration; otherwise notifications are in-app only.

---

#### Use Case 17 — Send and view chat messages

- **Use Case Name:** Send and view chat messages
- **Primary Actor:** Authenticated users
- **Goal in Context:** Users exchange direct messages and view general channel messages.
- **Preconditions:** User is authenticated.
- **Triggers:** User sends a message or opens a conversation.
- **Main Success Scenario:**
  1. User opens a conversation or general channel.
  2. User sends a message.
  3. System stores the message.
  4. Recipients view the message.
- **Extensions (Alternate Flows):**
  - 3a. Conversation unavailable → System shows appropriate state/message.
- **Postconditions:** Message is stored and visible to authorized participants.
- **Assumptions:** Chat messages are stored and read over REST, and delivered over Socket.io so an open conversation updates without a reload.

---

## Appendix: Requirement Coverage Summary

This appendix maps the proposal’s functional requirements to the EMS scope described above.

**Implemented in scope:**

1. Role-Based Authentication
2. Role-Based Dashboards
3. Attendance Management
4. Leave Management
5. Task Management
6. Employee Profile
7. Payslip Access
8. Team Management
9. Team Performance (reviewed via attendance/leave/WFH/progress data)
10. Employee Management
11. Attendance and Leave Administration
12. Payroll Management
13. Asset Management
14. Attendance Rules (work hours and grace time)
15. User and Role Management
16. System Settings and Audit Logs — audit logging is in scope; a separate general system-settings panel is excluded
17. Notifications
18. Chat System — stored messages over REST with real-time Socket.io delivery to open conversations

**Explicitly excluded or handled differently:**

- Holidays as a standalone configurable rule subsystem — not a separate module in current scope
- A dedicated general system-settings panel — not in scope
- Native mobile apps — out of scope; mobile web portability is the target

---

*End of Deliverable 1 — Planning & Requirement Elicitation.*
