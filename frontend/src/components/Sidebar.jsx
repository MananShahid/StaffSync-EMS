import { NavLink, Link } from "react-router-dom";
import {
  LayoutDashboard, Users, CalendarCheck, CalendarDays, Banknote,
  Bell, UserCircle, ShieldCheck, ScrollText, Mail, LogOut, X,
  ClipboardList, MessageSquare, TrendingUp, Clock, Shield, FileText, Home, UsersRound,
  ChevronRight, Building2, Network, UserPlus, CalendarRange, Crown, Package,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import BrandLogo from "./BrandLogo.jsx";

const initialsOf = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function Sidebar({ open, closing, onClose }) {
  const { user, logout } = useAuth();
  const { unread, chatUnread, leavePending } = useData();
  if (!user) return null;

  // Admins keep their photo on the user account; employees, HR and managers
  // keep it on their linked employee record.
  const avatarUrl = user.employee?.profilePhoto?.url || user.avatarUrl;

  // Each badge is driven by its own count — a notification must never light up
  // Chat or Leave Approvals.
  const badgeCount = (kind) =>
    kind === "chat" ? chatUnread
      : kind === "leaves" ? leavePending
        : kind === "notifications" ? unread
          : 0;

  const role = user.role;
  const isAdmin = role === "admin";
  const isSuperAdmin = isAdmin && !!user.isSuperAdmin;
  const isHr = role === "hr" || isAdmin;
  // Single-level leave routing: employees → manager, managers → HR, HR → admin.
  const isLeaveApprover = ["admin", "hr", "manager"].includes(role);
  // Only admin and manager hand out work.
  const canAssignWork = role === "admin" || role === "manager";

  const sections = [
    {
      title: "Overview",
      items: [
        { to: "/app", icon: LayoutDashboard, label: "Dashboard", end: true, tone: "#2563eb" },
        ...(role === "employee" ? [] : [{ to: "/app/employees", icon: Users, label: "Employees", tone: "#7c3aed" }]),
        ...(role === "employee" ? [] : [{ to: "/app/org-chart", icon: Network, label: "Org Chart", tone: "#0891b2" }]),
        ...(isHr ? [{ to: "/app/recruitment", icon: UserPlus, label: "Recruitment", tone: "#10b981" }] : []),
      ],
    },
    {
      title: "Work",
      items: [
        role === "employee"
          ? { to: "/app/my-attendance", icon: CalendarCheck, label: "My Attendance", tone: "#0ba5ec" }
          : { to: "/app/attendance", icon: CalendarCheck, label: "Attendance", tone: "#0ea5e9" },
        // Managers and HR are employees too and need their own clock log. Admin
        // attendance is managed from records, so admin gets no personal page.
        ...(role === "hr" || role === "manager"
          ? [{ to: "/app/my-attendance", icon: CalendarCheck, label: "My Attendance", tone: "#0ba5ec" }]
          : []),
        { to: "/app/working-time", icon: Clock, label: "Working Time", tone: "#f79009" },
        // Each role gets its routed leave queue plus the option to file its own.
        isLeaveApprover
          ? { to: "/app/leaves", icon: CalendarDays, label: "Leave Approvals", badge: "leaves", tone: "#f04438" }
          : { to: "/app/my-leaves", icon: CalendarDays, label: "My Leaves", tone: "#f04438" },
        ...(role === "employee"
          ? []
          : [{ to: "/app/coverage", icon: CalendarRange, label: "Coverage Planner", tone: "#14b8a6" }]),
        ...(role === "employee"
          ? []
          : [
              { to: "/app/wfh-approvals", icon: Home, label: "WFH Approvals", tone: "#12b76a" },
              // HR and managers have employee records and still file their own
              // leave. Admin accounts do not, so they only get the approval queue.
              ...(role === "hr" || role === "manager"
                ? [{ to: "/app/my-leaves", icon: CalendarDays, label: "My Leaves", tone: "#f04438" }]
                : []),
            ]),
        // Generating payroll is an HR/admin job; managers only ever read their
        // own slips, so send them to My Pay Slips instead of a route that
        // would silently bounce them back to the dashboard.
        role === "employee" || role === "manager"
          ? { to: "/app/my-payslips", icon: Banknote, label: "My Pay Slips", tone: "#7c3aed" }
          : { to: "/app/payroll", icon: Banknote, label: "Payroll", tone: "#7c3aed" },
        // Managers both hand out work and can be assigned work by an admin, so
        // they get their own queue next to the assignment page. Admin accounts
        // have no employee record and are never assignees.
        ...(canAssignWork
          ? [{ to: "/app/assignments", icon: ClipboardList, label: "Work Assignments", tone: "#6366f1" }]
          : []),
        ...(isAdmin
          ? []
          : [{ to: "/app/my-tasks", icon: ClipboardList, label: "My Tasks", tone: "#6366f1" }]),
        { to: "/app/chat", icon: MessageSquare, label: "Chat", badge: "chat", tone: "#06b6d4" },
        { to: "/app/progress", icon: TrendingUp, label: "Progress Reports", tone: "#12b76a" },
        // Team management lives on the manager portal (admin/HR can too).
        ...(role === "employee" ? [] : [{ to: "/app/teams", icon: UsersRound, label: "Teams", tone: "#ec4899" }]),
      ],
    },
    {
      // Appraisal requests are raised by employees and reviewed by
      // admin/HR/manager; complaints are raised by everyone and reviewed by
      // admin/HR. The pages themselves branch on role.
      title: "People",
      items: [
        { to: "/app/appraisals", icon: FileText, label: "Appraisals", tone: "#f59e0b" },
        { to: "/app/complaints", icon: Shield, label: "Complaints", tone: "#ef4444" },
      ],
    },
    {
      title: "Personal",
      items: [
        { to: "/app/notifications", icon: Bell, label: "Notifications", badge: "notifications", tone: "#f79009" },
        { to: "/app/profile", icon: UserCircle, label: isAdmin ? "Executive Profile" : "My Profile", tone: "#8b5cf6" },
      ],
    },
    ...(isAdmin || isHr
      ? [
          {
            title: "System",
            items: [
              ...(isSuperAdmin ? [{ to: "/app/admin/administrators", icon: Crown, label: "Administrators", tone: "#eab308" }] : []),
              { to: "/app/assets", icon: Package, label: "Assets", tone: "#f97316" },
              ...(isAdmin ? [{ to: "/app/admin/users", icon: ShieldCheck, label: "User Accounts", tone: "#0ea5e9" }] : []),
              ...(isAdmin ? [{ to: "/app/admin/organization", icon: Building2, label: "Organization", tone: "#f59e0b" }] : []),
              ...(isAdmin ? [{ to: "/app/admin/audit", icon: ScrollText, label: "Audit Logs", tone: "#64748b" }] : []),
              // Outbox bodies contain reset links and temporary passwords, so
              // only the super admin may read them.
              ...(isSuperAdmin ? [{ to: "/app/admin/emails", icon: Mail, label: "Email Inbox", tone: "#14b8a6" }] : []),
              // HR maintains the working-hours policy, so the settings page
              // is open to HR as well as the admin.
              ...(isHr ? [{ to: "/app/working-hours-settings", icon: Clock, label: "Working Hours", tone: "#f97316" }] : []),
            ],
          },
        ]
      : []),
  ];

  return (
    <aside className={`sidebar ${open ? "open" : ""} ${closing ? "closing" : ""}`}>
      <div className="sidebar-brand">
        <BrandLogo size={36} />
        <div>
          <div className="brand-name">StaffSync</div>
          <div className="brand-sub">Employee management</div>
        </div>
        <button className="icon-btn sidebar-close" onClick={onClose} aria-label="Close menu">
          <X size={18} />
        </button>
      </div>

      <div className="sidebar-nav-scroll">
        {sections.map((section) => (
          <div key={section.title} className="nav-section">
            <div className="nav-section-title">{section.title}</div>
            <ul className="nav-list">
              {section.items.map((item) => {
                const count = badgeCount(item.badge);
                return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => (isActive ? "active" : "")}
                  >
                    <item.icon className="nav-icon" size={17} style={{ color: item.tone }} />
                    {item.label}
                    {count > 0 && <span className="nav-badge">{count}</span>}
                  </NavLink>
                </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="sidebar-footer">
        <Link to="/app/profile" className="side-user">
          {avatarUrl ? (
            <img className="avatar avatar-sm avatar-img" src={avatarUrl} alt={`${user.name} profile`} />
          ) : (
            <span className="avatar avatar-sm">{initialsOf(user.name)}</span>
          )}
          <span className="side-user-body">
            <span className="side-user-name">{user.name}</span>
            <span className="side-user-mail">{user.email}</span>
          </span>
          <ChevronRight size={15} className="side-user-chev" />
        </Link>
        <button className="btn btn-outline btn-sm btn-block" onClick={logout}>
          <LogOut size={15} /> Log out
        </button>
      </div>
    </aside>
  );
}
