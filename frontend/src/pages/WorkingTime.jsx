import { useEffect, useState } from "react";
import { Clock, LogIn, LogOut, CalendarCheck, TrendingUp, Timer, Lock } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, StatusBadge, StatCard } from "../components/ui.jsx";

const hhmm = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const asClock = (secs) => {
  const s = Math.max(0, Math.floor(secs));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
};
const asDuration = (mins) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;

const minToClock = (hhmm, mins) => {
  const h = +hhmm.slice(0, 2);
  const m = +hhmm.slice(3);
  let total = h * 60 + m + mins;
  if (total >= 24 * 60) total -= 24 * 60;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
};

export default function WorkingTime() {
  const { user } = useAuth();
  const { toast } = useData();
  const [today, setToday] = useState(null);
  const [records, setRecords] = useState([]);
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [policy, setPolicy] = useState(null);

  const month = new Date().toISOString().slice(0, 7);

  const load = async (isAlive) => {
    try {
      const [t, a, w] = await Promise.all([
        api.get("/api/attendance/today"),
        api.get(`/api/attendance/me?month=${month}`),
        api.get("/api/working-hours"),
      ]);
      if (isAlive && !isAlive()) return;
      setToday(t.record);
      setRecords(a.records || []);
      setPolicy(w.policy);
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

  // Ticks every second while the user is on the clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const act = async (path) => {
    setBusy(true);
    try {
      const d = await api.post(path);
      toast(d.message, d.late ? "info" : "success");
      await load();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusy(false);
    }
  };

  /* ── Live figures ── */
  const isAdmin = user.role === "admin";
  const isLate = today?.status === "late";
  const clockedIn = !!today?.clockIn;
  const clockedOut = !!today?.clockOut;
  const liveSeconds = clockedIn && !clockedOut
    ? (now - new Date(today.clockIn)) / 1000
    : (today?.minutesWorked || 0) * 60;

  const workedToday = clockedOut ? today.minutesWorked : Math.floor(liveSeconds / 60);

  const days = records.filter((r) => ["present", "late"].includes(r.status));
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 6);
  const weekKey = weekStart.toISOString().slice(0, 10);
  const week = records.filter((r) => r.date >= weekKey).slice(-7).reverse();

  const monthMinutes = records.reduce((s, r) => s + (r.minutesWorked || 0), 0);
  const overtimeMinutes = records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0);

  if (loading) return <div className="page"><Spinner /></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Working Time</div>
          <div className="page-desc">
            {new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}
            {" • "}
            {isAdmin
              ? "administrators manage attendance — no clock-in required"
              : clockedIn
                ? clockedOut ? "day complete" : isLate ? "late arrival" : "on the clock"
                : "not clocked in yet"}
          </div>
        </div>
        <div className="flex">
          {isAdmin ? (
            <span className="badge badge-muted"><Lock size={14} /> Admin account — attendance is managed from records</span>
          ) : (
            <>
              <button className="btn btn-primary" onClick={() => act("/api/attendance/clock-in")} disabled={busy || clockedIn}>
                <LogIn size={17} /> Clock in
              </button>
              <button className="btn btn-outline" onClick={() => act("/api/attendance/clock-out")} disabled={busy || !clockedIn || clockedOut}>
                <LogOut size={17} /> Clock out
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live timer */}
      <div className="work-timer">
        <div className="work-timer-head">
          <span className={`work-live ${clockedIn && !clockedOut ? "is-live" : ""}`}>
            <Timer size={15} />
            {clockedIn && !clockedOut ? "Working now" : clockedOut ? "Total today" : "Not started"}
          </span>
          <span className="work-timer-hi">{user.name.split(" ")[0]}</span>
        </div>

        <div className="work-timer-value">{asClock(liveSeconds)}</div>
        <div className="work-timer-sub">            {isAdmin
              ? "Admins are not tracked on the clock"
              : clockedIn
                ? clockedOut
                  ? `Clocked in ${hhmm(today.clockIn)} → out ${hhmm(today.clockOut)}${isLate ? " · you were late" : ""}`
                  : isLate
                    ? `You are late — clocked in at ${hhmm(today.clockIn)}`
                    : `Clocked in at ${hhmm(today.clockIn)} — the timer is running`
                : "Clock in to start tracking your hours"}
        </div>

        <div className="work-timer-grid">
          <div><span>Clock in</span><b>{hhmm(today?.clockIn)}</b></div>
          <div><span>Clock out</span><b>{hhmm(today?.clockOut)}</b></div>
          <div><span>Worked</span><b>{asDuration(workedToday)}</b></div>
          <div><span>Status</span><b>{today?.status ? <StatusBadge status={today.status} /> : "—"}</b></div>
        </div>
      </div>

      {/* Working-hours policy (read-only for everyone) */}
      {policy && (
        <div className="card mt-2">
          <div className="card-head">
            <h3 className="card-title"><Lock size={15} /> Office & working-hours policy</h3>
            <div className="muted small">Set by the admin — what time the office opens, when you are expected, and the standard day length.</div>
          </div>
          <div className="form-grid">
            <div>
              <div className="small muted">Office opens</div>
              <div className="fw-600" style={{ fontSize: 18 }}>{policy.officeStartTime}</div>
            </div>
            <div>
              <div className="small muted">Office closes</div>
              <div className="fw-600" style={{ fontSize: 18 }}>{policy.officeEndTime}</div>
            </div>
            <div>
              <div className="small muted">Expected by (late threshold)</div>
              <div className="fw-600" style={{ fontSize: 18 }}>{policy.officeStartTime} + {policy.lateThresholdMinutes} min = {minToClock(policy.officeStartTime, policy.lateThresholdMinutes)}</div>
            </div>
            <div>
              <div className="small muted">Standard day</div>
              <div className="fw-600" style={{ fontSize: 18 }}>{policy.standardHoursMinutes / 60}h ({policy.standardHoursMinutes} min) — overtime after this</div>
            </div>
          </div>
        </div>
      )}

      {/* Month totals */}
      <div className="stat-grid mt-3">
        <StatCard icon={CalendarCheck} color="#4f46e5" value={days.length} label="Days worked this month" />
        <StatCard icon={Clock} color="#0284c7" value={asDuration(monthMinutes)} label="Hours this month" />
        <StatCard icon={TrendingUp} color="#059669" value={`${(overtimeMinutes / 60).toFixed(1)}h`} label="Overtime this month" />
      </div>

      {/* This week */}
      <div className="card mt-3" style={{ padding: 0 }}>
        <div style={{ padding: "14px 18px 0" }}><h3 className="card-title">Last 7 days</h3></div>
        {week.length === 0 ? (
          <p className="muted" style={{ padding: "0 18px 16px", fontSize: 13.5 }}>No entries yet this week.</p>
        ) : (
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr><th>Day</th><th>Status</th><th>Clock in</th><th>Clock out</th><th>Worked</th><th>Overtime</th></tr>
              </thead>
              <tbody>
                {week.map((r) => (
                  <tr key={r._id}>
                    <td><b>{new Date(`${r.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })}</b></td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>{hhmm(r.clockIn)}</td>
                    <td>{hhmm(r.clockOut)}</td>
                    <td>{r.minutesWorked ? asDuration(r.minutesWorked) : "—"}</td>
                    <td>{r.overtimeMinutes ? <span className="badge badge-success">+{(r.overtimeMinutes / 60).toFixed(1)}h</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
