import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Search, Bell, MessageSquare, Menu, ArrowUpRight,
  LayoutDashboard, Users, CalendarCheck, CalendarDays, Banknote,
  ClipboardList, TrendingUp, FileText, Shield, BellRing, UserCircle,
  MessageCircle, UsersRound, Clock, ShieldCheck, ScrollText, Mail, Home,
  Sun, Moon, Network, UserPlus, CalendarRange, Crown, Package,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { useTheme } from "../hooks/useTheme.js";

const TITLES = {
  "/app": "Dashboard",
  "/app/employees": "Employees",
  "/app/org-chart": "Org Chart",
  "/app/recruitment": "Recruitment",
  "/app/attendance": "Attendance",
  "/app/working-time": "Working Time",
  "/app/my-attendance": "My Attendance",
  "/app/leaves": "Leave Approvals",
  "/app/coverage": "Coverage Planner",
  "/app/my-leaves": "My Leaves",
  "/app/wfh-approvals": "WFH Approvals",
  "/app/payroll": "Payroll",
  "/app/my-payslips": "My Pay Slips",
  "/app/notifications": "Notifications",
  "/app/profile": "My Profile",
  "/app/assets": "Asset Management",
  "/app/admin/users": "User Accounts",
  "/app/admin/administrators": "Administrators",
  "/app/admin/audit": "Audit Logs",
  "/app/admin/emails": "Email Inbox",
  "/app/assignments": "Work Assignments",
  "/app/my-tasks": "My Tasks",
  "/app/chat": "Chat",
  "/app/progress": "Progress Reports",
  "/app/teams": "Teams",
  "/app/appraisals": "Appraisals",
  "/app/complaints": "Complaints",
  "/app/working-hours-settings": "Working Hours",
};

// Everything reachable from the search box, tagged with who may open it so the
// results never offer a page that would bounce the user back to the dashboard.
const PAGES = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, roles: ["all"] },
  { to: "/app/employees", label: "Employees", icon: Users, roles: ["admin", "hr", "manager"] },
  { to: "/app/org-chart", label: "Org Chart", icon: Network, roles: ["admin", "hr", "manager"] },
  { to: "/app/recruitment", label: "Recruitment", icon: UserPlus, roles: ["admin", "hr"] },
  { to: "/app/attendance", label: "Attendance", icon: CalendarCheck, roles: ["admin", "hr", "manager"] },
  { to: "/app/my-attendance", label: "My Attendance", icon: CalendarCheck, roles: ["employee", "hr", "manager"] },
  { to: "/app/working-time", label: "Working Time", icon: Clock, roles: ["all"] },
  { to: "/app/leaves", label: "Leave Approvals", icon: CalendarDays, roles: ["admin", "hr"] },
  { to: "/app/coverage", label: "Coverage Planner", icon: CalendarRange, roles: ["admin", "hr", "manager"] },
  { to: "/app/my-leaves", label: "My Leaves", icon: CalendarDays, roles: ["employee", "hr", "manager"] },
  { to: "/app/wfh-approvals", label: "WFH Approvals", icon: Home, roles: ["admin", "hr", "manager"] },
  { to: "/app/payroll", label: "Payroll", icon: Banknote, roles: ["admin", "hr"] },
  { to: "/app/my-payslips", label: "My Pay Slips", icon: Banknote, roles: ["all"] },
  { to: "/app/assignments", label: "Work Assignments", icon: ClipboardList, roles: ["admin", "manager"] },
  { to: "/app/my-tasks", label: "My Tasks", icon: ClipboardList, roles: ["all"] },
  { to: "/app/teams", label: "Teams", icon: UsersRound, roles: ["admin", "hr", "manager"] },
  { to: "/app/progress", label: "Progress Reports", icon: TrendingUp, roles: ["all"] },
  { to: "/app/appraisals", label: "Appraisals", icon: FileText, roles: ["all"] },
  { to: "/app/complaints", label: "Complaints", icon: Shield, roles: ["all"] },
  { to: "/app/chat", label: "Chat", icon: MessageCircle, roles: ["all"] },
  { to: "/app/notifications", label: "Notifications", icon: BellRing, roles: ["all"] },
  { to: "/app/profile", label: "My Profile", icon: UserCircle, roles: ["all"] },
  { to: "/app/assets", label: "Asset Management", icon: Package, roles: ["admin", "hr"] },
  { to: "/app/admin/users", label: "User Accounts", icon: ShieldCheck, roles: ["admin"] },
  { to: "/app/admin/administrators", label: "Administrators", icon: Crown, roles: ["admin"], superAdmin: true },
  { to: "/app/admin/audit", label: "Audit Logs", icon: ScrollText, roles: ["admin"] },
  { to: "/app/admin/emails", label: "Email Inbox", icon: Mail, roles: ["admin"], superAdmin: true },
  { to: "/app/working-hours-settings", label: "Working Hours", icon: Clock, roles: ["admin"] },
];

// The one primary action a role actually performs from the top bar.
const CTA = {
  admin: { to: "/app/payroll", label: "Run payroll" },
  hr: { to: "/app/payroll", label: "Run payroll" },
  manager: { to: "/app/assignments", label: "Assign work" },
  employee: { to: "/app/my-leaves", label: "Request leave" },
};

export default function Topbar({ onMenu }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unread, chatUnread } = useData();
  const { theme, toggle } = useTheme();

  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  const results = useMemo(() => {
    const allowed = PAGES.filter(
      (p) =>
        (p.roles.includes("all") || p.roles.includes(user?.role)) &&
        (!p.superAdmin || user?.isSuperAdmin)
    );
    const term = q.trim().toLowerCase();
    if (!term) return allowed.slice(0, 6);
    return allowed.filter((p) => p.label.toLowerCase().includes(term)).slice(0, 6);
  }, [q, user?.role, user?.isSuperAdmin]);

  // ⌘K / Ctrl+K focuses the box from anywhere in the workspace.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Clicking anywhere else closes the result list.
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const go = (to) => {
    setOpen(false);
    setQ("");
    inputRef.current?.blur();
    navigate(to);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); return; }
    if (e.key === "Enter" && results[active]) { e.preventDefault(); go(results[active].to); }
  };

  const title = pathname === "/app/profile" && user?.role === "admin"
    ? "Executive Profile"
    : TITLES[pathname] || "Workspace";
  const cta = CTA[user?.role] || CTA.employee;

  return (
    <header className="topbar">
      <div className="topbar-left">
        {onMenu && (
          <button className="icon-btn topbar-menu" onClick={onMenu} aria-label="Open menu">
            <Menu size={18} />
          </button>
        )}
        <div className="crumb-row">
          <span>Workspace</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">{title}</span>
        </div>
      </div>

      <div className="topbar-right">
        <div className="search-box" ref={boxRef}>
          <Search size={15} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Search pages…"
            aria-label="Search pages"
          />
          <span className="search-kbd">⌘K</span>
          {open && (
            <div className="search-pop">
              {results.length === 0 && <div className="search-empty">No page matches “{q.trim()}”.</div>}
              {results.map((r, i) => (
                <button
                  key={r.to}
                  className={`search-item ${i === active ? "is-active" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r.to)}
                >
                  <r.icon size={15} />
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="icon-btn theme-toggle"
          onClick={toggle}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          aria-pressed={theme === "dark"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <Link to="/app/chat" className="icon-btn icon-chat" aria-label="Chat">
          <MessageSquare size={17} />
          {chatUnread > 0 && <span className="icon-dot" />}
        </Link>
        <Link to="/app/notifications" className="icon-btn icon-bell" aria-label="Notifications">
          <Bell size={17} />
          {unread > 0 && <span className="icon-dot" />}
        </Link>

        <Link to={cta.to} className="btn btn-cta">
          {cta.label} <ArrowUpRight size={15} />
        </Link>
      </div>
    </header>
  );
}
