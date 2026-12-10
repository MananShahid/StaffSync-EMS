import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Home,
  Pencil,
} from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, StatusBadge, Modal } from "../components/ui.jsx";

// ------ small helpers ------
const fmtDate = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const hhmm = (d) =>
  d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

const asDuration = (mins) =>
  mins
    ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`
    : "—";

const OT_BADGE = (m) =>
  m ? <span className="badge badge-success">+{(m / 60).toFixed(1)}h</span> : "—";

export default function MyAttendance() {
  const { toast } = useData();

  // persisted pickers
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  // tab: monthly clock records vs. combined history (attendance + leave + wfh)
  const [tab, setTab] = useState("records");

  // monthly records
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  // history (all-time, paginated by the api)
  const [history, setHistory] = useState([]);
  const [histLoading, setHistLoading] = useState(true);

  // WFH request modal state
  const [wfhOpen, setWfhOpen] = useState(false);
  const [wfhDate, setWfhDate] = useState("");
  const [wfhReason, setWfhReason] = useState("");
  const [wfhSubmitting, setWfhSubmitting] = useState(false);
  const [wfhError, setWfhError] = useState(null);
  const [wfhCancelId, setWfhCancelId] = useState(null); // id of a pending request the employee can cancel from the modal

  // attendance correction requests (own)
  const [corrections, setCorrections] = useState([]);
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrDate, setCorrDate] = useState(new Date().toISOString().slice(0, 10));
  const [corrIn, setCorrIn] = useState("");
  const [corrOut, setCorrOut] = useState("");
  const [corrReason, setCorrReason] = useState("");
  const [corrSubmitting, setCorrSubmitting] = useState(false);
  const [corrError, setCorrError] = useState(null);

  // ---------- monthly clock records ----------
  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .get(`/api/attendance/me?month=${month}`)
      .then((d) => { if (alive) setRecords(d.records || []); })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [month]);

  const totalHours = records.reduce((s, r) => s + (r.minutesWorked || 0), 0);
  const otHours = records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0) / 60;

  // ---------- combined history ----------
  useEffect(() => {
    let alive = true;
    setHistLoading(true);
    Promise.all([
      api.get(`/api/attendance/me?month=${month}`),
      api.get("/api/leave/me"),
      api.get("/api/attendance/wfh/me"),
    ])
      .then(([att, leaves, wfh]) => {
        const rows = [];

        // attendance rows
        for (const r of att.records || []) {
          rows.push({
            kind: "attendance",
            date: r.date,
            status: r.status,
            clockIn: r.clockIn,
            clockOut: r.clockOut,
            minutesWorked: r.minutesWorked,
            overtimeMinutes: r.overtimeMinutes,
            wfhStatus: r.wfhStatus,
            wfhRequest: r.wfhRequest,
            note: r.note,
          });
        }

        // leave rows
        for (const l of leaves.leaves || []) {
          // one row per day for readability
          const cur = new Date(l.fromDate + "T00:00:00");
          const end = new Date(l.toDate + "T00:00:00");
          while (cur <= end) {
            const ds = cur.toISOString().slice(0, 10);
            const dow = cur.getDay();
            rows.push({
              kind: "leave",
              date: ds,
              status: l.status,
              leaveType: l.type,
              leaveDays: l.days,
              leaveId: l._id,
              reason: l.reason,
              skippedWeekend: dow === 0 || dow === 6,
            });
            cur.setDate(cur.getDate() + 1);
          }
        }

        // WFH rows already captured as attendance with wfhStatus; nothing else to add
        if (!alive) return;
        setHistory(
          rows
            .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0)
            .slice(0, 100)
        );
      })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setHistLoading(false); });
    return () => { alive = false; };
  }, [month]);

  // own correction requests
  useEffect(() => {
    let alive = true;
    api
      .get("/api/attendance/requests/me")
      .then((d) => { if (alive) setCorrections(d.requests || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // today's WFH snapshot (used by the request dialog & the today summary)
  const [todayWfh, setTodayWfh] = useState(null);
  const [myWfhRequests, setMyWfhRequests] = useState([]);
  useEffect(() => {
    let alive = true;
    api
      .get("/api/attendance/wfh/me")
      .then((d) => {
        if (!alive) return;
        setTodayWfh(d.today);
        setMyWfhRequests(d.requests || []);
      })
      .catch((e) => { if (alive) toastError(toast, e); });
    return () => { alive = false; };
  }, []);

  // ---------- WFH request submit ----------
  const submitWfh = async (e) => {
    e.preventDefault();
    if (!wfhDate || !wfhReason.trim()) return;
    setWfhSubmitting(true);
    setWfhError(null);
    try {
      const d = await api.post("/api/attendance/wfh-request", {
        date: wfhDate,
        reason: wfhReason.trim(),
      });
      toast(d.message || "Request submitted");
      setWfhOpen(false);
      setWfhDate("");
      setWfhReason("");
      // refresh the latest views
      const [att, leaves, wfh2] = await Promise.all([
        api.get(`/api/attendance/me?month=${month}`),
        api.get("/api/leave/me"),
        api.get("/api/attendance/wfh/me"),
      ]);
      setRecords(att.records || []);
      setTodayWfh(wfh2.today);
      setMyWfhRequests(wfh2.requests || []);
    } catch (err) {
      setWfhError(err.message);
    } finally {
      setWfhSubmitting(false);
    }
  };

  // ---------- WFH request cancel (employee cancels their own pending request) ----------
  const cancelWfh = async (id) => {
    if (!id) return;
    try {
      const d = await api.post(`/api/attendance/wfh/${id}/cancel`);
      toast(d.message || "Request cancelled");
      setWfhOpen(false);
      setWfhDate("");
      setWfhReason("");
      setWfhError(null);
      setWfhCancelId(null);
      // refresh the latest views
      const [att, leaves, wfh2] = await Promise.all([
        api.get(`/api/attendance/me?month=${month}`),
        api.get("/api/leave/me"),
        api.get("/api/attendance/wfh/me"),
      ]);
      setRecords(att.records || []);
      setTodayWfh(wfh2.today);
      setMyWfhRequests(wfh2.requests || []);
    } catch (err) {
      setWfhError(err.message);
    }
  };

  // ---------- attendance correction submit ----------
  const submitCorrection = async (e) => {
    e.preventDefault();
    if (!corrDate || !corrIn || !corrReason.trim()) return;
    setCorrSubmitting(true);
    setCorrError(null);
    try {
      const d = await api.post("/api/attendance/requests", {
        date: corrDate,
        clockIn: corrIn,
        clockOut: corrOut,
        reason: corrReason.trim(),
      });
      toast(d.message || "Correction request submitted");
      setCorrOpen(false);
      setCorrIn("");
      setCorrOut("");
      setCorrReason("");
      const fresh = await api.get("/api/attendance/requests/me");
      setCorrections(fresh.requests || []);
    } catch (err) {
      setCorrError(err.message);
    } finally {
      setCorrSubmitting(false);
    }
  };

  // A pending/approved request already exists for the chosen date → disable submit
  const hasRequestForDate = (date) => {
    if (!date || !myWfhRequests.length) return false;
    return myWfhRequests.some(
      (r) => String(r.date) === String(date) && ["pending", "approved"].includes(r.status)
    );
  };

  // When the modal opens (or the date changes), surface a cancel affordance if the
  // chosen date already has a pending request the employee can cancel.
  useEffect(() => {
    if (!wfhOpen) {
      setWfhCancelId(null);
      return;
    }
    if (!wfhDate) {
      // No date chosen yet — if there's a pending request for today, offer cancel
      const pendingToday = myWfhRequests.find(
        (r) => r.date === new Date().toISOString().slice(0, 10) && r.status === "pending"
      );
      setWfhCancelId(pendingToday?._id || null);
      return;
    }
    const match = myWfhRequests.find(
      (r) => String(r.date) === String(wfhDate) && r.status === "pending"
    );
    setWfhCancelId(match?._id || null);
  }, [wfhOpen, wfhDate, myWfhRequests]);

  // ---------- helpers for history rows ----------
  const isWfh = (r) => r.wfhStatus === "approved" || r.status === "workFromHome";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">My Attendance</div>
          <div className="page-desc">
            {records.length} records • {Math.floor(totalHours / 60)}h {totalHours % 60}m worked • {otHours.toFixed(1)}h overtime
          </div>
        </div>
        <div className="flex">
          <button
            className={`btn ${tab === "records" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setTab("records")}
          >
            <CalendarCheck size={16} /> Monthly log
          </button>
          <button
            className={`btn ${tab === "history" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setTab("history")}
          >
            Attendance history
          </button>
          {/* Only show the WFH request button when there's no pending/approved
              WFH request for today. A pending request can still be cancelled from
              the modal once it's open (see the cancel affordance below). */}
          {(() => {
            const hasTodayWfh = todayWfh && ["requested", "approved"].includes(todayWfh.wfhStatus);
            const pendingToday = myWfhRequests.some(
              (r) => r.date === new Date().toISOString().slice(0, 10) && r.status === "pending"
            );
            if (hasTodayWfh || pendingToday) return null;
            return (
              <button
                className="btn btn-outline"
                onClick={() => { setWfhOpen(true); setWfhError(null); setWfhCancelId(null); }}
                title="Request work from home"
              >
                <Home size={16} /> Request WFH
              </button>
            );
          })()}
          <button
            className="btn btn-outline"
            onClick={() => { setCorrOpen(true); setCorrError(null); }}
            title="Ask for a wrong clock-in or clock-out to be corrected"
          >
            <Pencil size={16} /> Request correction
          </button>
        </div>
      </div>

      <input
        className="input"
        type="month"
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        style={{ width: 170 }}
      />

      {loading || histLoading ? (
        <Spinner />
      ) : tab === "records" ? (
        records.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="No records this month"
            hint="Clock in from your dashboard to create records"
          />
        ) : (
          <div className="card" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Clock in</th>
                    <th>Clock out</th>
                    <th>Worked</th>
                    <th>Overtime</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r._id}>
                      <td>
                        <b>{fmtDate(r.date)}</b>
                        {isWfh(r) && (
                          <div className="small muted mt-1">
                            {r.wfhStatus === "requested"
                              ? "WFH requested"
                              : r.wfhStatus === "approved"
                                ? "Work from home"
                                : "WFH rejected"}
                          </div>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={r.status} />
                        {r.wfhStatus === "requested" && (
                          <span className="badge badge-warning ml-1">pending</span>
                        )}
                      </td>
                      <td>{hhmm(r.clockIn)}</td>
                      <td>{hhmm(r.clockOut)}</td>
                      <td>{asDuration(r.minutesWorked)}</td>
                      <td>{OT_BADGE(r.overtimeMinutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        history.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="No attendance history yet"
            hint="Clock-ins, leaves, and work-from-home days will appear here"
          />
        ) : (
          <div className="card" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Clock in</th>
                    <th>Clock out</th>
                    <th>Worked</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => {
                    if (row.skippedWeekend) return null;
                    const isLeave = row.kind === "leave";
                    const isWfhRow = isWfh(row);
                    return (
                      <tr key={row.date + row.kind + (row.leaveId || "")}>
                        <td>
                          <b>{fmtDate(row.date)}</b>
                          {row.skippedWeekend && (
                            <div className="small muted">weekend</div>
                          )}
                        </td>
                        <td>
                          {isLeave ? (
                            <span className="badge badge-info">{row.leaveType} leave</span>
                          ) : isWfhRow ? (
                            <span className="badge badge-primary">Work from home</span>
                          ) : (
                            <StatusBadge status={row.status} />
                          )}
                        </td>
                        <td>
                          {isLeave ? (
                            <StatusBadge status={row.status} />
                          ) : isWfhRow ? (
                            <span className="badge badge-primary">{row.wfhStatus}</span>
                          ) : (
                            <StatusBadge status={row.status} />
                          )}
                          {row.wfhStatus === "requested" && (
                            <span className="badge badge-warning ml-1">pending</span>
                          )}
                        </td>
                        <td>{hhmm(row.clockIn)}</td>
                        <td>{hhmm(row.clockOut)}</td>
                        <td>{asDuration(row.minutesWorked)}</td>
                        <td className="small">
                          {isLeave ? (
                            <span className="muted">{row.reason}</span>
                          ) : row.note ? (
                            <span className="muted">{row.note}</span>
                          ) : row.wfhStatus === "requested" ? (
                            <span className="muted">Awaiting approval</span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* -------- Own attendance correction requests -------- */}
      {corrections.length > 0 && (
        <div className="card" style={{ marginTop: 18 }}>
          <h3 className="card-title" style={{ marginTop: 0 }}><Pencil size={16} /> My correction requests</h3>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>Date</th><th>Requested times</th><th>Reason</th><th>Status</th><th>Decided by</th></tr></thead>
              <tbody>
                {corrections.slice(0, 8).map((c) => (
                  <tr key={c._id}>
                    <td><b>{fmtDate(c.date)}</b></td>
                    <td>{hhmm(c.clockIn)} → {c.clockOut ? hhmm(c.clockOut) : "open"}</td>
                    <td className="small"><div className="reason-cell">{c.reason}</div></td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="small muted">{c.decidedBy?.name || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* -------- Request an attendance correction -------- */}
      {corrOpen && (
        <Modal
          title="Request an attendance correction"
          onClose={() => { if (!corrSubmitting) setCorrOpen(false); }}
          size="small"
        >
          <form onSubmit={submitCorrection}>
            <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
              Ask your manager to fix a wrong clock-in/out. The record only changes
              after the request is approved, and the original times are kept for audit.
            </p>
            {corrError && (
              <div className="card" style={{ background: "#fef2f2", border: "1px solid #fecaca", marginBottom: 14, padding: "10px 12px" }}>
                <div className="small" style={{ color: "#991b1b", fontWeight: 600 }}>Could not submit</div>
                <div className="small" style={{ color: "#7f1d1d" }}>{corrError}</div>
              </div>
            )}
            <div className="field">
              <label className="label">Date</label>
              <input
                className="input"
                type="date"
                required
                value={corrDate}
                onChange={(e) => setCorrDate(e.target.value)}
              />
              <span className="small muted">Must be a day you already have a record for</span>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">Correct clock in</label>
                <input className="input" type="time" required value={corrIn} onChange={(e) => setCorrIn(e.target.value)} />
              </div>
              <div className="field">
                <label className="label">Correct clock out</label>
                <input className="input" type="time" value={corrOut} onChange={(e) => setCorrOut(e.target.value)} />
                <span className="small muted">Leave empty if still open</span>
              </div>
            </div>
            <div className="field">
              <label className="label">Reason</label>
              <textarea
                className="textarea"
                rows={3}
                required
                placeholder="E.g. I forgot to clock out before leaving the office"
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
              />
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setCorrOpen(false)} disabled={corrSubmitting}>
                Close
              </button>
              <button type="submit" className="btn btn-primary" disabled={corrSubmitting || !corrIn || !corrReason.trim()}>
                {corrSubmitting ? "Submitting…" : "Submit request"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* -------- Request work from home (mounted only when opened) -------- */}
      {wfhOpen && (
      <Modal
        title="Request work from home"
        onClose={() => {
          if (wfhSubmitting) return; // don't close while a request is in flight
          setWfhOpen(false);
        }}
        size="small"
      >
        <form onSubmit={submitWfh}>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
            Request to work remotely on a future working day. Your manager
            acknowledges the request first, then HR or an administrator gives the
            final approval, and your attendance record is updated accordingly.
          </p>

          {wfhError && (
            <div className="card" style={{ background: "#fef2f2", border: "1px solid #fecaca", marginBottom: 14, padding: "10px 12px" }}>
              <div className="small" style={{ color: "#991b1b", fontWeight: 600 }}>Could not submit</div>
              <div className="small" style={{ color: "#7f1d1d" }}>{wfhError}</div>
            </div>
          )}

          {/* If there's a pending request for the chosen date (or today when the
              modal opens with no date selected), offer a cancel affordance. */}
          {wfhCancelId && (
            <div className="card" style={{ background: "#fffbeb", border: "1px solid #fde68a", marginBottom: 14, padding: "10px 12px" }}>
              <div className="small" style={{ color: "#92400e", fontWeight: 600 }}>You have a pending request</div>
              <div className="small" style={{ color: "#78350f" }}>
                You already requested WFH for {wfhDate || "this day"}. Submitting a new request for a
                different date is still allowed below — or cancel this pending request first.
              </div>
              <div className="flex" style={{ justifyContent: "flex-end", marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: "#92400e", borderColor: "#fde68a" }}
                  onClick={() => cancelWfh(wfhCancelId)}
                  disabled={wfhSubmitting}
                >
                  Cancel this request
                </button>
              </div>
            </div>
          )}

          <div className="form-row">
            <div className="field">
              <label className="label">Date</label>
              <input
                className={`input ${wfhError && !wfhDate ? "input-error" : ""}`}
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={wfhDate}
                onChange={(e) => { setWfhDate(e.target.value); setWfhError(null); }}
              />
              <span className="small muted">Working day only (Mon–Fri)</span>
            </div>
          </div>

          <div className="field">
            <label className="label">Reason</label>
            <textarea
              className={`textarea ${wfhError && !wfhReason.trim() ? "input-error" : ""}`}
              required
              rows={3}
              placeholder="E.g. home internet maintenance, caring for a family member, etc."
              value={wfhReason}
              onChange={(e) => { setWfhReason(e.target.value); setWfhError(null); }}
            />
          </div>

          <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                if (wfhSubmitting) return;
                setWfhOpen(false);
              }}
              disabled={wfhSubmitting}
            >
              Close
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={wfhSubmitting || !wfhDate || !wfhReason.trim() || hasRequestForDate(wfhDate)}
              title={hasRequestForDate(wfhDate) ? "A WFH request already exists for this date" : ""}
            >
              {wfhSubmitting ? "Submitting…" : hasRequestForDate(wfhDate) ? "Request exists" : "Submit request"}
            </button>
          </div>
        </form>
      </Modal>
      )}
    </div>
  );
}
