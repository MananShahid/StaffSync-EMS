import { useEffect, useState } from "react";
import { CalendarCheck, Clock, CalendarClock, Pencil, Home, Check, X } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, StatusBadge, StatCard, Modal } from "../components/ui.jsx";

// "HH:MM" from a stored timestamp, for <input type="time">
const toTimeInput = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
};

const wfhLabel = (r) => {
  if (r.wfhStatus === "requested")
    return <span className="badge badge-warning">WFH requested</span>;
  if (r.wfhStatus === "approved")
    return <span className="badge badge-primary">Work from home</span>;
  if (r.wfhStatus === "rejected")
    return <span className="badge badge-danger">WFH rejected</span>;
  return null;
};

export default function Attendance() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();
  const canEditTimes = ["admin", "hr"].includes(user.role);
  const [editing, setEditing] = useState(null);
  const [times, setTimes] = useState({ clockIn: "", clockOut: "" });
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("daily");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadCorrections = () =>
    api.get("/api/attendance/requests?status=pending")
      .then((d) => setCorrections(d.requests || []))
      .catch((e) => toastError(toast, e));

  // Load the list for the active tab. Only the newest reply may update the
  // page, so a slow reply for a past tab or date is dropped.
  const loadKind = (isAlive) => {
    setLoading(true);
    const done = () => { if (isAlive()) setLoading(false); };
    if (tab === "daily") {
      api.get(`/api/attendance?date=${date}`).then((d) => { if (isAlive()) setRecords(d.records); }).catch((e) => { if (isAlive()) toastError(toast, e); }).finally(done);
    } else if (tab === "summary") {
      api.get(`/api/attendance/summary?month=${month}`).then((d) => { if (isAlive()) setSummary(d.summary); }).catch((e) => { if (isAlive()) toastError(toast, e); }).finally(done);
    } else {
      loadCorrections().finally(done);
    }
  };

  useEffect(() => {
    let alive = true;
    loadKind(() => alive);
    return () => { alive = false; };
  }, [tab, date, month, employeeRevision]);

  const decideCorrection = async (id, decision) => {
    let note = "";
    if (decision === "reject") {
      const input = window.prompt("Reason for rejecting this correction (optional)");
      if (input === null) return;
      note = input;
    }
    try {
      const d = await api.put(`/api/attendance/requests/${id}/decide`, { decision, note });
      toast(d.message);
      loadCorrections();
    } catch (e) {
      toastError(toast, e);
    }
  };

  const presentCount = records.filter((r) => r.status === "present").length;
  const lateCount = records.filter((r) => r.status === "late").length;
  const leaveCount = records.filter((r) => r.status === "leave").length;

  const openEditor = (r) => {
    setEditing(r);
    setTimes({ clockIn: toTimeInput(r.clockIn), clockOut: toTimeInput(r.clockOut) });
    setNote(r.note || "");
  };

  const saveTimes = async (e) => {
    e.preventDefault();
    if (!note.trim()) return toast("A reason is required for a manual correction", "error");
    setSaving(true);
    try {
      const d = await api.put(`/api/attendance/${editing._id}/times`, { ...times, note: note.trim() });
      toast(d.message);
      setEditing(null);
      const fresh = await api.get(`/api/attendance?date=${date}`);
      setRecords(fresh.records);
    } catch (err) {
      toastError(toast, err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Attendance</div>
          <div className="page-desc">Monitor punctuality and presence across the company</div>
        </div>
        <div className="flex">
          <button className={`btn ${tab === "daily" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("daily")}>Daily log</button>
          <button className={`btn ${tab === "summary" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("summary")}>Monthly summary</button>
          <button className={`btn ${tab === "corrections" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("corrections")}>
            Correction requests
          </button>
        </div>
      </div>

      {tab === "daily" && (
        <>
          <div className="toolbar">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <span className="badge badge-primary">{presentCount} present</span>
            <span className="badge badge-warning">{lateCount} late</span>
            <span className="badge badge-info">{leaveCount} on leave</span>
          </div>

          {loading ? <Spinner /> : records.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No attendance records for this date" hint="It may be a weekend or holiday" />
          ) : (
            <div className="card" style={{ padding: 0 }}>
              <div className="table-wrap" style={{ border: "none" }}>
                <table>
                  <thead><tr><th>Employee</th><th>Status</th><th>Clock in</th><th>Clock out</th><th>Worked</th><th>Late by</th>{canEditTimes && <th />}<th>Work from home</th></tr></thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r._id}>
                        <td>
                          <b>{r.employee?.fullName}</b>
                          <div className="small muted">{r.employee?.employeeCode} • {r.employee?.department}</div>
                        </td>
                        <td><StatusBadge status={r.status} /></td>
                        <td>{r.clockIn ? new Date(r.clockIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                        <td>{r.clockOut ? new Date(r.clockOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                        <td>{r.minutesWorked ? `${Math.floor(r.minutesWorked / 60)}h ${r.minutesWorked % 60}m` : "—"}</td>
                        <td>{r.minutesLate ? <span className="badge badge-warning">+{r.minutesLate}m</span> : "—"}</td>
                        {canEditTimes && (
                          <td>
                            <button className="btn btn-sm btn-outline" onClick={() => openEditor(r)}>
                              <Pencil size={13} /> Edit times
                            </button>
                          </td>
                        )}
                        <td>{wfhLabel(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Admin/HR: correct a wrong or missing clock-in/clock-out */}
      {editing && (
        <Modal title={`Edit times — ${editing.employee?.fullName || ""}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveTimes}>
            <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
              {editing.employee?.employeeCode} • {new Date(`${editing.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}
              <br />Worked time, lateness, overtime and status are recalculated automatically.
            </p>
            <div className="form-row">
              <div className="field">
                <label className="label">Clock in</label>
                <input className="input" type="time" required value={times.clockIn} onChange={(e) => setTimes((t) => ({ ...t, clockIn: e.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Clock out</label>
                <input className="input" type="time" value={times.clockOut} onChange={(e) => setTimes((t) => ({ ...t, clockOut: e.target.value }))} />
                <span className="small muted">Leave empty if they are still working</span>
              </div>
            </div>
            <div className="field">
              <label className="label">Reason for this correction</label>
              <textarea
                className="textarea"
                rows={2}
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Employee forgot to clock out — verified with the department manager"
              />
              <span className="small muted">Stored in the audit log with your name and the new times</span>
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={saving || !note.trim()}>
              {saving ? "Saving…" : "Save times"}
            </button>
          </form>
        </Modal>
      )}

      {tab === "corrections" && (
        loading ? <Spinner /> : corrections.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No pending correction requests" hint="Requests routed to you will appear here" />
        ) : (
          <div className="card" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead><tr><th>Employee</th><th>Date</th><th>Requested times</th><th>Reason</th><th></th></tr></thead>
                <tbody>
                  {corrections.map((c) => (
                    <tr key={c._id}>
                      <td><b>{c.employee?.fullName}</b><div className="small muted">{c.employee?.employeeCode} • {c.employee?.department}</div></td>
                      <td>{new Date(`${c.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })}</td>
                      <td>
                        {toTimeInput(c.clockIn)} → {c.clockOut ? toTimeInput(c.clockOut) : "open"}
                        <div className="small muted">was {c.original?.clockIn ? toTimeInput(c.original.clockIn) : "—"} → {c.original?.clockOut ? toTimeInput(c.original.clockOut) : "open"}</div>
                      </td>
                      <td className="small"><div className="reason-cell">{c.reason}</div></td>
                      <td>
                        <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                          <button className="btn btn-sm btn-success" onClick={() => decideCorrection(c._id, "approve")}><Check size={13} /> Approve</button>
                          <button className="btn btn-sm btn-danger" onClick={() => decideCorrection(c._id, "reject")}><X size={13} /> Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {tab === "summary" && (
        loading ? <Spinner /> : (
          <div className="card" style={{ padding: 0 }}>
            <div className="flex-between" style={{ padding: "16px 20px 0" }}>
              <h3 className="card-title" style={{ margin: 0 }}><CalendarClock size={16} /> Monthly summary</h3>
              <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: 170 }} />
            </div>
            <div className="table-wrap mt-2" style={{ border: "none" }}>
              <table>
                <thead><tr><th>Employee</th><th>Present</th><th>Late</th><th>Leave</th><th>Absent</th><th>Overtime</th></tr></thead>
                <tbody>
                  {summary.map((s) => (
                    <tr key={s.employee._id}>
                      <td><b>{s.employee.fullName}</b><div className="small muted">{s.employee.employeeCode} • {s.employee.department}</div></td>
                      <td><span className="badge badge-success">{s.present}</span></td>
                      <td><span className="badge badge-warning">{s.late}</span></td>
                      <td><span className="badge badge-info">{s.leave}</span></td>
                      <td><span className="badge badge-danger">{s.absent}</span></td>
                      <td>{s.overtimeHours}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}
    </div>
  );
}
