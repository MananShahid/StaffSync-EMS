import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users, CalendarCheck, CalendarClock, CalendarDays, Banknote, TrendingUp,
  Clock, LogIn, LogOut, UserCheck, ClipboardList, ArrowUpRight, ArrowDownRight,
  MoreHorizontal, Bell, Megaphone, ShieldCheck, Sparkles, Wallet, CalendarRange, Package,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell,
} from "recharts";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Avatar, StatCard, Spinner, EmptyState } from "../components/ui.jsx";

/* ── formatting helpers ───────────────────────────────────── */
const two = (n) => String(n).padStart(2, "0");
const monthKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}`;
const monthLabel = (period) => {
  const [y, m] = String(period).split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-US", { month: "short", year: "numeric" });
};
const shortMonth = (period) => {
  const [y, m] = String(period).split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-US", { month: "short" });
};
const compact = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(v);
};
const ago = (iso) => {
  if (!iso) return "";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
const dayFmt = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const STATUS_META = {
  resigned: { label: "Resigned", cls: "badge-muted", dot: "#98a2b3" },
  "on-leave": { label: "On leave", cls: "badge-warning", dot: "#f79009" },
  active: { label: "Active", cls: "badge-success", dot: "#12b76a" },
};
const statusMeta = (s) => STATUS_META[s] || STATUS_META.active;

const NOTIF_META = {
  announcement: { icon: Megaphone, color: "#7c3aed" },
  payroll: { icon: Banknote, color: "#12b76a" },
  leave: { icon: CalendarDays, color: "#f79009" },
  system: { icon: Bell, color: "#2f6bff" },
};

const TASK_COLOR = {
  todo: "#98a2b3",
  "in-progress": "#2f6bff",
  review: "#f79009",
  completed: "#12b76a",
};
const TASK_LABEL = { todo: "To do", "in-progress": "In progress", review: "In review", completed: "Completed" };

/* ── attendance gauge ─────────────────────────────────────── */
function Gauge({ segments, total, caption }) {
  const R = 60, CX = 84, CY = 74, L = Math.PI * R;
  const sum = segments.reduce((s, x) => s + x.value, 0) || 1;
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? 6 : 0;
  let offset = 0;

  return (
    <div className="gauge-wrap">
      <svg width="168" height="88" viewBox="0 0 168 88" role="img" aria-label={caption}>
        <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke="rgba(148, 163, 184, 0.28)" strokeWidth="13" strokeLinecap="round" />
        {segments.map((s, i) => {
          if (!s.value) return null;
          const len = (s.value / sum) * L;
          const dash = Math.max(len - gap, 1);
          const el = (
            <path
              key={i}
              d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
              fill="none" stroke={s.color} strokeWidth="13" strokeLinecap="round"
              strokeDasharray={`${dash} ${L - dash}`} strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
        <text x={CX} y={CY - 12} textAnchor="middle" fontSize="25" fontWeight="800" fill="currentColor">{total}</text>
        <text x={CX} y={CY + 3} textAnchor="middle" fontSize="9" letterSpacing="0.09em" fill="#98a2b3">PRESENT</text>
      </svg>
      <div className="gauge-legend">
        {segments.map((s) => (
          <div key={s.label} className="gauge-leg">
            <i className="dot" style={{ background: s.color }} />
            <span>{s.label}</span>
            <b>{s.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── payroll / earnings bar chart ─────────────────────────── */
function ExpenseCard({ rows, title, subtitle }) {
  const data = (rows || []).slice(-6).map((r) => ({
    label: shortMonth(r.period),
    total: r.total,
    slips: r.slips,
    period: r.period,
  }));

  const sum = data.reduce((a, r) => a + r.total, 0);
  const avg = data.length ? Math.round(sum / data.length) : 0;
  const last = data[data.length - 1];
  const prev = data[data.length - 2];
  const delta = last && prev && prev.total ? ((last.total - prev.total) / prev.total) * 100 : null;

  return (
    <div className="chart-card">
      <div className="chart-head">
        <div>
          <div className="chart-title">{title}</div>
          <div className="chart-sub">{subtitle}</div>
        </div>
        <div className="chart-legend">
          <span><i className="dot" style={{ background: "#2f6bff" }} />Net pay</span>
          {delta !== null && (
            <span className={`kpi-delta ${delta >= 0 ? "up" : "down"}`}>
              {delta >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <EmptyState icon={Wallet} title="No payroll data yet" hint="Generate payroll to see the expense trend" />
      ) : (
        <>
          <div className="flex" style={{ gap: 26, margin: "6px 0 2px" }}>
            <div>
              <div className="small muted">Total · {data.length} months</div>
              <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>PKR {compact(sum)}</div>
            </div>
            <div>
              <div className="small muted">Average / month</div>
              <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>PKR {compact(avg)}</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={212}>
            <BarChart data={data} margin={{ top: 14, right: 6, left: -14, bottom: 0 }} barSize={26}>
              <defs>
                <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2f6bff" />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.62} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.22)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#98a2b3" }} dy={6} />
              <YAxis tickLine={false} axisLine={false} tickFormatter={compact} tick={{ fontSize: 11, fill: "#98a2b3" }} width={52} />
              <Tooltip
                cursor={{ fill: "rgba(47,107,255,0.05)" }}
                contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12 }}
                formatter={(v, _n, p) => [`PKR ${Number(v).toLocaleString()} · ${p.payload.slips} slip(s)`, p.payload.period]}
              />
              <Bar dataKey="total" fill="url(#expenseFill)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
    </div>
  );
}

/* ── project timeline (Gantt-style) ───────────────────────── */
function TimelineCard({ tasks, title, subtitle }) {
  const items = (tasks || [])
    .filter((t) => t.start)
    .map((t) => {
      const start = new Date(t.start);
      const endRaw = new Date(t.completedAt || t.due || t.start);
      return { ...t, startD: start, endD: endRaw < start ? start : endRaw };
    })
    .sort((a, b) => a.startD - b.startD)
    .slice(0, 7);

  if (items.length === 0) {
    return (
      <div className="chart-card">
        <div className="card-head-row"><div className="chart-title">{title}</div></div>
        <EmptyState icon={CalendarRange} title="No assignments to plot" hint="Assigned work appears here from its start date to its due date" />
      </div>
    );
  }

  const today = new Date();
  const starts = items.map((t) => t.startD.getTime());
  const ends = items.map((t) => t.endD.getTime());
  const min = new Date(Math.min(...starts, today.getTime()) - 86400000);
  const max = new Date(Math.max(...ends, today.getTime()) + 86400000);
  const span = Math.max(1, max - min);
  const pos = (d) => {
    const p = ((new Date(d).getTime() - min.getTime()) / span) * 100;
    return Math.min(100, Math.max(0, p));
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => new Date(min.getTime() + span * f));

  return (
    <div className="chart-card">
      <div className="chart-head">
        <div>
          <div className="chart-title">{title}</div>
          <div className="chart-sub">{subtitle}</div>
        </div>
        <div className="tl-legend">
          {Object.keys(TASK_COLOR).map((k) => (
            <span key={k}><i className="dot" style={{ background: TASK_COLOR[k] }} />{TASK_LABEL[k]}</span>
          ))}
        </div>
      </div>

      <div className="tl-rows">
        {items.map((t) => {
          const left = pos(t.startD);
          const width = Math.max(pos(t.endD) - left, 1.6);
          const color = TASK_COLOR[t.status] || "#98a2b3";
          return (
            <div className="tl-row" key={t._id}>
              <div className="tl-label">
                <div className="tl-name" title={t.title}>{t.title}</div>
                <div className="tl-sub">{t.assignee} · due {t.due ? dayFmt(t.due) : "—"}</div>
              </div>
              <div className="tl-track">
                {ticks.map((d, i) => <span key={i} className="tl-gridline" style={{ left: `${pos(d)}%` }} />)}
                <span
                  className="tl-bar"
                  style={{ left: `${left}%`, width: `${width}%`, background: color }}
                  title={`${t.title} — ${TASK_LABEL[t.status] || t.status}: ${dayFmt(t.startD)} → ${dayFmt(t.endD)}`}
                />
                <span className="tl-today" style={{ left: `${pos(today)}%` }} title="Today" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="tl-axis">
        <div />
        <div className="tl-ticks">
          {ticks.map((d, i) => (
            <span key={i} className="tl-tick" style={{ left: `${pos(d)}%` }}>{dayFmt(d)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── shared panels ────────────────────────────────────────── */
function TodoPanel({ items }) {
  return (
    <div className="chart-card">
      <div className="card-head-row">
        <div className="chart-title">Things to do</div>
        <Sparkles size={15} style={{ color: "#98a2b3" }} />
      </div>
      <div className="todo-list">
        {items.map((t) => (
          <Link key={t.key} to={t.to} className="todo">
            <span className="todo-icon" style={{ background: t.bg, color: t.color }}><t.icon size={15} /></span>
            <span>
              <span className="todo-title">{t.title}</span>
              <span className="todo-text">{t.text}</span>
            </span>
            <span className={`todo-pill ${t.done ? "" : "act"}`}>{t.done ? "DONE" : "OPEN"}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function AnnouncementsCard({ feed, compactMode }) {
  return (
    <div className="chart-card">
      <div className="card-head-row">
        <div className="chart-title">Recent announcements</div>
        <Link to="/app/notifications" className="link-more">All</Link>
      </div>
      {feed.length === 0 ? (
        <div className="small muted" style={{ paddingBottom: 12 }}>Announcements from HR will appear here.</div>
      ) : (
        feed.slice(0, compactMode ? 2 : 3).map((n) => {
          const meta = NOTIF_META[n.type] || NOTIF_META.system;
          const Icon = meta.icon;
          return (
            <div className="ann-item" key={n._id}>
              <span className="ann-chip" style={{ background: meta.color }}><Icon size={15} /></span>
              <span style={{ minWidth: 0 }}>
                <div className="ann-title">{n.title}</div>
                <div className="ann-meta"><i className="dot" style={{ background: meta.color }} />{n.type} · {ago(n.createdAt)}</div>
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}

function EmployeesCard({ employees }) {
  return (
    <div className="card">
      <div className="card-head-row">
        <div className="chart-title">Employees list</div>
        <Link to="/app/employees" className="link-more">See all</Link>
      </div>
      {employees.length === 0 ? (
        <EmptyState icon={Users} title="No employees yet" hint="Add your first employee from the directory" />
      ) : (
        <div className="table-wrap">
          <table className="emp-table">
            <thead>
              <tr><th>Employee</th><th>Role</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {employees.slice(0, 5).map((e) => {
                const m = statusMeta(e.status);
                return (
                  <tr key={e._id}>
                    <td>
                      <div className="emp-cell">
                        <Avatar person={e} size={34} fontSize={12} square />
                        <span>
                          <div className="emp-name">{e.fullName}</div>
                          <div className="emp-code">{e.employeeCode}</div>
                        </span>
                      </div>
                    </td>
                    <td>{e.designation || "—"}</td>
                    <td>
                      <span className={`badge ${m.cls}`}>
                        <i className="status-dot" style={{ background: m.dot }} />{m.label}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link to="/app/employees" className="btn btn-outline btn-sm">
                        <UserCheck size={13} /> View profile
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const ASSET_COLORS = {
  assigned: "#2f6bff",
  available: "#12b76a",
  maintenance: "#f79009",
  retired: "#98a2b3",
};

function AssetsCard({ assets }) {
  const summary = assets || {};
  const total = summary.total || 0;
  const data = [
    { name: "Assigned", value: summary.assigned || 0, color: ASSET_COLORS.assigned },
    { name: "Available", value: summary.available || 0, color: ASSET_COLORS.available },
    { name: "Maintenance", value: summary.maintenance || 0, color: ASSET_COLORS.maintenance },
    { name: "Retired", value: summary.retired || 0, color: ASSET_COLORS.retired },
  ].filter((item) => item.value > 0);

  return (
    <div className="chart-card">
      <div className="chart-head">
        <div>
          <div className="chart-title">Company assets</div>
          <div className="chart-sub">Assignment status across the company inventory</div>
        </div>
        <div className="chart-legend">
          <span><i className="dot" style={{ background: ASSET_COLORS.assigned }} />Utilisation {summary.utilization ?? 0}%</span>
        </div>
      </div>

      {total === 0 ? (
        <EmptyState
          icon={Package}
          title="No assets recorded yet"
          hint="Add inventory from Asset Management to see this graph"
        />
      ) : (
        <div className="flex" style={{ gap: 24, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative", width: 210, height: 190, flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                >
                  {data.map((item) => <Cell key={item.name} fill={item.color} />)}
                </Pie>
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
              }}
            >
              <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em" }}>{total}</div>
              <div className="small muted">total assets</div>
            </div>
          </div>

          <div style={{ flex: 1, minWidth: 210 }}>
            {data.map((item) => (
              <div className="mini-row" key={item.name}>
                <span><i className="dot" style={{ background: item.color }} />{item.name}</span>
                <b style={{ marginLeft: "auto" }}>{item.value}</b>
              </div>
            ))}
            <div className="small muted" style={{ marginTop: 10 }}>
              {summary.assigned || 0} of {total} assets are currently assigned to employees.
            </div>
            {summary.categories?.length > 0 && (
              <div className="chip-row" style={{ marginTop: 10 }}>
                {summary.categories.slice(0, 5).map((category) => (
                  <span className="badge badge-muted" key={category.name}>
                    {category.name} · {category.count}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* Live clock-in widget shared by employee, HR and manager dashboards. */
function ClockCard() {
  const { toast } = useData();
  const [today, setToday] = useState(null);
  const [now, setNow] = useState(new Date());
  const [busy, setBusy] = useState(false);

  const load = async (isAlive) => {
    try {
      const d = await api.get("/api/attendance/today");
      if (isAlive && !isAlive()) return;
      setToday(d.record);
    } catch (e) { if (!isAlive || isAlive()) toastError(toast, e); }
  };

  useEffect(() => {
    let alive = true;
    load(() => alive);
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const act = async (path) => {
    if (busy) return;
    setBusy(true);
    try {
      const d = await api.post(path);
      toast(d.message, d.late ? "info" : "success");
      await load();
    } catch (e) { toastError(toast, e); }
    finally { setBusy(false); }
  };

  const time = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
  const dateStr = now.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const isLate = today?.status === "late";

  return (
    <div className="clock-widget">
      <div className="flex-between" style={{ position: "relative", zIndex: 1 }}>
        <div>
          <div className="clock-time">{time}</div>
          <div className="clock-date">{dateStr}</div>
        </div>
        <div className="clock-actions">
          <button
            className="btn btn-lg"
            style={{ background: "rgba(255,255,255,0.18)", color: "#fff", border: "1px solid rgba(255,255,255,0.35)" }}
            onClick={() => act("/api/attendance/clock-in")}
            disabled={busy || today?.clockIn}
          >
            <LogIn size={18} /> Clock In
          </button>
          <button
            className="btn btn-lg"
            style={{ background: "#fff", color: "var(--primary)" }}
            onClick={() => act("/api/attendance/clock-out")}
            disabled={busy || !today?.clockIn || today?.clockOut}
          >
            <LogOut size={18} /> Clock Out
          </button>
        </div>
      </div>
      <div className="clock-status">
        {today?.clockIn
          ? today?.clockOut
            ? `✅ Day complete — ${Math.floor(today.minutesWorked / 60)}h ${today.minutesWorked % 60}m logged.${isLate ? " You were late today." : ""}`
            : isLate
              ? `🟠 You are late — clocked in at ${new Date(today.clockIn).toLocaleTimeString()}.`
              : `🟢 Clocked in at ${new Date(today.clockIn).toLocaleTimeString()} — you are on the clock.`
          : "⚪ Not clocked in yet today."}
      </div>
    </div>
  );
}

/* Small action menu for the KPI cards. Closes on outside click or Escape. */
function KpiMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="kpi-menu-wrap" ref={ref}>
      <button
        type="button"
        className="kpi-menu-btn"
        aria-label="Card actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="kpi-menu-list" role="menu">
          {items.map((item) => (
            <Link key={item.label} to={item.to} role="menuitem" onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── role router ──────────────────────────────────────────── */
export default function Dashboard() {
  const { user } = useAuth();
  if (user.role === "employee") return <EmployeeDashboard />;
  if (user.role === "manager") return <ManagerDashboard />;
  return <OrgDashboard hr={user.role === "hr"} />;
}

/* ================= ADMIN / HR ================= */
function OrgDashboard({ hr }) {
  const { notifications, unread, employeeRevision } = useData();
  const [stats, setStats] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    // HR does not assign work, so it has no assignment list to load.
    const taskRequest = hr ? Promise.resolve({ tasks: [] }) : api.get("/api/tasks");
    Promise.allSettled([
      api.get("/api/admin/stats"),
      api.get("/api/employees"),
      api.get("/api/reports/analytics"),
      taskRequest,
    ]).then(([s, e, a, t]) => {
      if (!alive) return;
      if (s.status === "fulfilled") setStats(s.value); else setStats({ error: true });
      if (e.status === "fulfilled") setEmployees(e.value.employees || []);
      if (a.status === "fulfilled") setAnalytics(a.value);
      if (t.status === "fulfilled") setTasks(t.value.tasks || []);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [employeeRevision, hr]);

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;
  if (!stats || stats.error) return <EmptyState title="Could not load analytics" hint="Try refreshing the page" />;

  const { cards, deptAgg = [], monthlyHires = [], recentAudit = [] } = stats;
  const payRows = analytics?.payroll || [];
  const latest = payRows[payRows.length - 1];
  const before = payRows[payRows.length - 2];
  const delta = latest && before && before.total ? ((latest.total - before.total) / before.total) * 100 : null;

  const counts = new Map(monthlyHires.filter((m) => m._id).map((m) => [m._id, m.count]));
  const anchorMonth = counts.size ? [...counts.keys()].sort().pop() : monthKey();
  const [ay, am] = anchorMonth.split("-").map(Number);
  const hireData = [];
  for (let i = 7; i >= 0; i -= 1) {
    const d = new Date(ay, am - 1 - i, 1);
    hireData.push({ month: d.toLocaleString("en-US", { month: "short" }), hires: counts.get(monthKey(d)) || 0 });
  }

  const present = cards.todayPresent || 0;
  const late = cards.todayLate || 0;
  const onLeave = cards.onLeaveToday || 0;
  const notIn = Math.max(0, (cards.totalEmployees || 0) - present - late - onLeave);
  const gauge = [
    { label: "Present", value: present, color: "#12b76a" },
    { label: "Late", value: late, color: "#f79009" },
    { label: "On leave", value: onLeave, color: "#7c3aed" },
    { label: "Not in", value: notIn, color: "#d0d5dd" },
  ];

  const openTasks = tasks.filter((t) => t.status !== "completed").length;
  const payrollMissing = latest?.period !== monthKey();

  const todo = [
    {
      key: "leaves",
      icon: CalendarDays,
      color: "#f79009",
      bg: "#fffaeb",
      title: cards.pendingLeaves > 0
        ? `${cards.pendingLeaves} leave request${cards.pendingLeaves === 1 ? "" : "s"} awaiting approval`
        : "No leave requests waiting",
      text: cards.pendingLeaves > 0 ? "Open the approvals queue to review them" : "Every request has been decided",
      to: "/app/leaves",
      done: cards.pendingLeaves === 0,
    },
    ...(!hr
      ? [{
          key: "tasks",
          icon: ClipboardList,
          color: "#2f6bff",
          bg: "#edf3ff",
          title: openTasks > 0 ? `${openTasks} assignment${openTasks === 1 ? "" : "s"} still open` : "No open assignments",
          text: openTasks > 0 ? "Check progress with the people you assigned" : "Everything you handed out is complete",
          to: "/app/assignments",
          done: openTasks === 0,
        }]
      : []),
    hr
      ? {
          key: "payroll",
          icon: Banknote,
          color: "#12b76a",
          bg: "#ecfdf3",
          title: payrollMissing ? `Payroll not run for ${monthLabel(monthKey())}` : `Payroll complete for ${monthLabel(latest.period)}`,
          text: payrollMissing ? "Generate this month's pay slips" : `${latest.slips} slips generated`,
          to: "/app/payroll",
          done: !payrollMissing,
        }
      : {
          key: "notifs",
          icon: Bell,
          color: "#7c3aed",
          bg: "#f4f0ff",
          title: unread > 0 ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "Inbox is clear",
          text: unread > 0 ? "Leave decisions, pay slips and announcements" : "You are all caught up",
          to: "/app/notifications",
          done: unread === 0,
        },
  ];

  const feed = (notifications || []).filter((n) => ["announcement", "system", "payroll", "leave"].includes(n.type));
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">{hr ? "People operations" : "Organization overview"}</div>
          <div className="page-desc">
            {hr
              ? "Attendance, leave and payroll across the organization."
              : "Live workforce analytics across every department."}
          </div>
        </div>
        <span className="date-chip"><Clock size={13} /> {today}</span>
      </div>

      {hr && (
        <div style={{ marginBottom: 14 }}>
          <ClockCard />
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-head">
            <span>Employees</span>
            <KpiMenu items={[
              { label: "View employees", to: "/app/employees" },
              { label: "Open org chart", to: "/app/org-chart" },
            ]} />
          </div>
          <div className="kpi-value">{cards.totalEmployees}</div>
          <div className="kpi-foot">
            <span><i className="dot" style={{ background: "#2f6bff" }} />Active accounts {cards.activeUsers}</span>
            <span><i className="dot" style={{ background: "#f04438" }} />Inactive {cards.inactiveUsers ?? 0}</span>
            <span><i className="dot" style={{ background: "#f79009" }} />On leave {onLeave}</span>
            <span><i className="dot" style={{ background: "#12b76a" }} />Departments {deptAgg.length}</span>
            <span><i className="dot" style={{ background: "#7c3aed" }} />HR {cards.totalHr ?? 0} · Managers {cards.totalManagers ?? 0}</span>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-head">
            <span>Payroll · {periodHeading(latest, monthKey())}</span>
            <KpiMenu items={[
              { label: "Open payroll", to: "/app/payroll" },
              { label: "Review leave approvals", to: "/app/leaves" },
            ]} />
          </div>
          <div className="kpi-value">
            <span className="unit">PKR</span>{compact(latest?.total || 0)}
            {delta !== null && (
              <span className={`kpi-delta ${delta >= 0 ? "up" : "down"}`}>
                {delta >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                {Math.abs(delta).toFixed(1)}%
              </span>
            )}
          </div>
          <div className="kpi-foot">
            {latest && latest.slips > 0 ? (
              <>
                <span><i className="dot" style={{ background: "#12b76a" }} />Paid {latest.slips} slips</span>
                <span><i className="dot" style={{ background: "#7c3aed" }} />Average {compact(Math.round(latest.total / latest.slips))}</span>
              </>
            ) : (
              <span><i className="dot" style={{ background: "#f79009" }} />Not generated for this month yet</span>
            )}
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-head">
            <span>Attendance today</span>
            <KpiMenu items={[
              { label: "View attendance", to: "/app/attendance" },
              { label: "Review leave approvals", to: "/app/leaves" },
            ]} />
          </div>
          <Gauge segments={gauge} total={present + late} caption="Attendance today" />
        </div>
      </div>

      <div className="dash-grid">
        <div className="chart-card">
          <div className="chart-head">
            <div>
              <div className="chart-title">Workforce growth</div>
              <div className="chart-sub">New hires per month · last 8 months</div>
            </div>
            <div className="chart-legend"><span><i className="dot" style={{ background: "#2f6bff" }} />Hires</span></div>
          </div>
          <ResponsiveContainer width="100%" height={244}>
            <AreaChart data={hireData} margin={{ top: 12, right: 6, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="hiresFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2f6bff" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#2f6bff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.22)" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#98a2b3" }} dy={6} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fontSize: 11, fill: "#98a2b3" }} width={46} />
              <Tooltip
                contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12 }}
                formatter={(v) => [`${v} hired`, "Hires"]}
              />
              <Area type="monotone" dataKey="hires" stroke="#2f6bff" strokeWidth={2.5} fill="url(#hiresFill)" activeDot={{ r: 4 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <TodoPanel items={todo} />
      </div>

      <div className="dash-grid">
        <ExpenseCard
          rows={payRows}
          title="Payroll expense"
          subtitle="Total net pay per month · all employees"
        />
        <AnnouncementsCard feed={feed} />
      </div>

      <div style={{ marginTop: 14 }}>
        <AssetsCard assets={stats.assets} />
      </div>

      <div style={{ marginTop: 14 }}>
        <TimelineCard
          tasks={analytics?.tasks || []}
          title="Project delivery timeline"
          subtitle="Assigned work from start date to deadline · red line marks today"
        />
      </div>

      <div className="dash-grid">
        <EmployeesCard employees={employees} />

        {hr ? (
          <div className="chart-card">
            <div className="card-head-row">
              <div className="chart-title">Payroll snapshot</div>
              <Link to="/app/payroll" className="link-more">Open</Link>
            </div>
            {latest ? (
              <>
                <div className="mini-row"><span>Period</span><b style={{ marginLeft: "auto" }}>{monthLabel(latest.period)}</b></div>
                <div className="mini-row"><span>Pay slips</span><b style={{ marginLeft: "auto" }}>{latest.slips}</b></div>
                <div className="mini-row"><span>Gross pay</span><b style={{ marginLeft: "auto" }}>PKR {compact(latest.gross)}</b></div>
                <div className="mini-row"><span>Deductions</span><b style={{ marginLeft: "auto", color: "#b42318" }}>− PKR {compact(latest.deductions)}</b></div>
                <div className="mini-row"><span>Net paid</span><b style={{ marginLeft: "auto" }}>PKR {compact(latest.total)}</b></div>
              </>
            ) : (
              <div className="small muted" style={{ paddingBottom: 12 }}>No payroll has been generated yet.</div>
            )}
          </div>
        ) : (
          <div className="chart-card">
            <div className="card-head-row">
              <div className="chart-title">Recent activity</div>
              <Link to="/app/admin/audit" className="link-more">Log</Link>
            </div>
            {recentAudit.length === 0 ? (
              <div className="small muted" style={{ paddingBottom: 12 }}>No activity recorded yet.</div>
            ) : (
              recentAudit.slice(0, 4).map((log) => (
                <div className="mini-row" key={log._id}>
                  <ShieldCheck size={14} style={{ color: "#98a2b3", flexShrink: 0 }} />
                  <b>{log.actorName || "system"}</b>
                  <span style={{ textTransform: "capitalize" }}>{(log.action || "").replace(/\./g, " ")}</span>
                  <span style={{ marginLeft: "auto", color: "#98a2b3", flexShrink: 0 }}>{ago(log.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const periodHeading = (latest, fallback) => monthLabel(latest?.period || fallback);

/* ================= MANAGER ================= */
function ManagerDashboard() {
  const { notifications, employeeRevision } = useData();
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api.get("/api/admin/stats"),
      api.get("/api/reports/analytics"),
      api.get("/api/tasks"),
    ]).then(([s, a, t]) => {
      if (!alive) return;
      setStats(s.status === "fulfilled" ? s.value : { error: true });
      setAnalytics(a.status === "fulfilled" ? a.value : { payroll: [], tasks: [] });
      setTasks(t.status === "fulfilled" ? t.value.tasks || [] : []);
    });
    return () => { alive = false; };
  }, [employeeRevision]);

  if (!stats) return <div className="spinner-wrap"><Spinner /></div>;
  if (stats.error) return <EmptyState title="Could not load team analytics" hint="Please refresh the page" />;

  const { cards, teamAttendance = [] } = stats;
  const chartData = teamAttendance.map((m) => ({
    name: m.name.split(" ")[0],
    Present: m.present,
    Late: m.late,
    Leave: m.leave,
    Absent: m.absent,
  }));
  const feed = (notifications || []).filter((n) => ["announcement", "system", "leave"].includes(n.type));
  const open = tasks.filter((t) => t.status !== "completed").length;

  const todo = [
    {
      key: "tasks",
      icon: ClipboardList,
      color: "#2f6bff",
      bg: "#edf3ff",
      title: open > 0 ? `${open} assignment${open === 1 ? "" : "s"} still open` : "No open assignments",
      text: open > 0 ? "Chase the people you assigned work to" : "Everything you handed out is complete",
      to: "/app/assignments",
      done: open === 0,
    },
    {
      key: "wfh",
      icon: CalendarCheck,
      color: "#f79009",
      bg: "#fffaeb",
      title: "Review work-from-home requests",
      text: "Approve or decline your team's remote days",
      to: "/app/wfh-approvals",
      done: false,
    },
    {
      key: "progress",
      icon: TrendingUp,
      color: "#12b76a",
      bg: "#ecfdf3",
      title: "Generate a progress report",
      text: "Turn this month's numbers into a summary",
      to: "/app/progress",
      done: false,
    },
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Team overview</div>
          <div className="page-desc">
            Employees assigned to you — {new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}
          </div>
        </div>
        <Link to="/app/wfh-approvals" className="btn btn-outline">Review WFH</Link>
      </div>

      <div style={{ marginBottom: 14 }}>
        <ClockCard />
      </div>

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-head"><span>Assigned employees</span><Users size={15} className="kpi-menu" /></div>
          <div className="kpi-value">{cards.teamMembers}</div>
          <div className="kpi-foot">
            <span><i className="dot" style={{ background: "#12b76a" }} />Present {cards.presentToday + cards.lateToday}</span>
            <span><i className="dot" style={{ background: "#f79009" }} />Late {cards.lateToday}</span>
            <span><i className="dot" style={{ background: "#7c3aed" }} />Leave {cards.onLeaveToday}</span>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-head"><span>Open assignments</span><ClipboardList size={15} className="kpi-menu" /></div>
          <div className="kpi-value">{cards.openTasks}</div>
          <div className="kpi-foot"><span><i className="dot" style={{ background: "#2f6bff" }} />Assigned by you and not yet complete</span></div>
        </div>
        <div className="kpi">
          <div className="kpi-head"><span>Attendance rate</span><TrendingUp size={15} className="kpi-menu" /></div>
          <div className="kpi-value">
            {cards.teamMembers ? Math.round(((cards.presentToday + cards.lateToday) / cards.teamMembers) * 100) : 0}
            <span className="unit">%</span>
          </div>
          <div className="kpi-foot"><span><i className="dot" style={{ background: "#12b76a" }} />Share of the team clocked in today</span></div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="chart-card">
          <div className="chart-head">
            <div>
              <div className="chart-title">Team attendance — this month</div>
              <div className="chart-sub">Days per member by status</div>
            </div>
            <div className="chart-legend">
              <span><i className="dot" style={{ background: "#12b76a" }} />Present</span>
              <span><i className="dot" style={{ background: "#f79009" }} />Late</span>
              <span><i className="dot" style={{ background: "#7c3aed" }} />Leave</span>
              <span><i className="dot" style={{ background: "#f04438" }} />Absent</span>
            </div>
          </div>
          {chartData.length === 0 ? (
            <EmptyState icon={Users} title="No employees assigned yet" hint="An admin can assign employees to you from Organization → Manager assignments" />
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={chartData} margin={{ top: 12, right: 6, left: -16, bottom: 0 }} barSize={22}>
                <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#98a2b3" }} dy={6} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fontSize: 11, fill: "#98a2b3" }} width={46} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12 }} />
                <Bar dataKey="Present" stackId="a" fill="#12b76a" />
                <Bar dataKey="Late" stackId="a" fill="#f79009" />
                <Bar dataKey="Leave" stackId="a" fill="#7c3aed" />
                <Bar dataKey="Absent" stackId="a" fill="#f04438" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <TodoPanel items={todo} />
      </div>

      <div className="dash-grid">
        <ExpenseCard rows={analytics?.payroll || []} title="My earnings" subtitle="Net pay from your own pay slips" />
        <AnnouncementsCard feed={feed} compactMode />
      </div>

      <div style={{ marginTop: 14 }}>
        <TimelineCard
          tasks={analytics?.tasks || []}
          title="Project delivery timeline"
          subtitle="Work you assigned, from start date to deadline · red line marks today"
        />
      </div>

      {teamAttendance.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-head-row"><div className="chart-title">Member breakdown</div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Member</th><th>Department</th><th>Present</th><th>Late</th><th>Leave</th><th>Absent</th></tr></thead>
              <tbody>
                {teamAttendance.map((m) => (
                  <tr key={m.code}>
                    <td>
                      <div className="emp-cell">
                        <Avatar person={{ name: m.name }} photo={m.photo} size={28} fontSize={11} square className="avatar-sm" />
                        <span>
                          <div className="emp-name">{m.name}</div>
                          <div className="emp-code">{m.code}</div>
                        </span>
                      </div>
                    </td>
                    <td>{m.department}</td>
                    <td><span className="badge badge-success">{m.present}</span></td>
                    <td><span className="badge badge-warning">{m.late}</span></td>
                    <td><span className="badge badge-info">{m.leave}</span></td>
                    <td><span className="badge badge-danger">{m.absent}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= EMPLOYEE ================= */
function EmployeeDashboard() {
  const { user } = useAuth();
  const { toast } = useData();
  const [now, setNow] = useState(new Date());
  const [balances, setBalances] = useState({});
  const [slips, setSlips] = useState([]);
  const [records, setRecords] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (isAlive) => {
    try {
      const [b, p, a, an] = await Promise.all([
        api.get("/api/leave/balances"),
        api.get("/api/payroll/me"),
        api.get("/api/attendance/me"),
        api.get("/api/reports/analytics").catch(() => ({ payroll: [], tasks: [] })),
      ]);
      if (isAlive && !isAlive()) return;
      setBalances(b.balances || {});
      setSlips(p.payrolls || []);
      setRecords(a.records || []);
      setAnalytics(an);
    } catch (e) {
      if (!isAlive || isAlive()) toastError(toast, e);
    } finally {
      if (!isAlive || isAlive()) setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    load(() => alive);
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const dateStr = now.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const presentDays = records.filter((r) => ["present", "late"].includes(r.status)).length;
  const lateDays = records.filter((r) => r.status === "late").length;
  const latestSlip = slips[0];
  const chart = records.slice(-30).map((r) => ({ date: r.date.slice(8), hours: +(r.minutesWorked / 60).toFixed(1) }));

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;

  const buckets = [
    { key: "annual", label: "Annual", max: 20, color: "#2f6bff" },
    { key: "sick", label: "Sick", max: 10, color: "#12b76a" },
    { key: "casual", label: "Casual", max: 8, color: "#f79009" },
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Hi {user.name.split(" ")[0]} 👋</div>
          <div className="page-desc">Here is your workday at a glance.</div>
        </div>
        <span className="date-chip"><Clock size={13} /> {dateStr}</span>
      </div>

      <ClockCard />

      <div className="stat-grid mt-3">
        <StatCard icon={CalendarCheck} color="#2f6bff" value={presentDays} label="Days present this month" />
        <StatCard icon={CalendarClock} color="#f79009" value={lateDays} label="Late arrivals" />
        <StatCard icon={CalendarDays} color="#12b76a" value={(balances.annual ?? 0) + (balances.sick ?? 0) + (balances.casual ?? 0)} label="Leave days remaining" />
        <StatCard
          icon={Banknote}
          color="#7c3aed"
          value={latestSlip ? latestSlip.netSalary.toLocaleString() : "—"}
          label={latestSlip ? `Net salary (${latestSlip.period})` : "No pay slip yet"}
        />
      </div>

      <div className="dash-grid">
        <div className="chart-card">
          <div className="chart-head">
            <div>
              <div className="chart-title">My attendance</div>
              <div className="chart-sub">Hours logged over the last 30 records</div>
            </div>
            <div className="chart-legend"><span><i className="dot" style={{ background: "#2f6bff" }} />Hours</span></div>
          </div>
          {records.length === 0 ? (
            <EmptyState title="No records yet" hint="Clock in to start building your history" />
          ) : (
            <ResponsiveContainer width="100%" height={232}>
              <AreaChart data={chart} margin={{ top: 12, right: 6, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="hoursGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f6bff" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="#2f6bff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#98a2b3" }} dy={6} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#98a2b3" }} width={42} unit="h" />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12 }} />
                <Area type="monotone" dataKey="hours" stroke="#2f6bff" strokeWidth={2.5} fill="url(#hoursGrad)" activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card">
          <div className="card-head-row"><div className="chart-title">Leave balance</div></div>
          {buckets.map((b) => {
            const left = balances[b.key] ?? b.max;
            const usedPct = Math.min(100, Math.max(0, ((b.max - left) / b.max) * 100));
            return (
              <div className="balance-row" key={b.key}>
                <div className="k"><span>{b.label} leave</span><b>{left} / {b.max} days</b></div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${usedPct}%`, background: b.color }} />
                </div>
              </div>
            );
          })}
          <div style={{ display: "grid", gap: 9, marginTop: 16 }}>
            <Link to="/app/my-leaves" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><CalendarDays size={16} /> Apply for leave</Link>
            <Link to="/app/my-tasks" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><ClipboardList size={16} /> View my tasks</Link>
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <ExpenseCard rows={analytics?.payroll || []} title="My earnings" subtitle="Net pay per month from your pay slips" />
        <div className="chart-card">
          <div className="card-head-row"><div className="chart-title">Quick actions</div></div>
          <div style={{ display: "grid", gap: 9 }}>
            <Link to="/app/my-payslips" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><Banknote size={16} /> Download pay slips</Link>
            <Link to="/app/working-time" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><Clock size={16} /> Working time today</Link>
            <Link to="/app/progress" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><TrendingUp size={16} /> My progress reports</Link>
            <Link to="/app/profile" className="btn btn-outline" style={{ justifyContent: "flex-start" }}><UserCheck size={16} /> Update my profile</Link>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <TimelineCard
          tasks={analytics?.tasks || []}
          title="My project timeline"
          subtitle="Work assigned to you, from start date to deadline · red line marks today"
        />
      </div>
    </div>
  );
}
