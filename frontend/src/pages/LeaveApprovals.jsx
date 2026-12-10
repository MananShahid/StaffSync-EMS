import { useEffect, useState } from "react";
import { CalendarDays, Check, X, Eye, Clock, ShieldCheck, AlertTriangle } from "lucide-react";
import api, { errorText } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Avatar, Spinner, EmptyState, StatusBadge, LeaveStatusBadge, ManagerStageBadge, Modal } from "../components/ui.jsx";

const LEAVE_TYPES = ["annual", "sick", "casual", "unpaid"];

// "2026-10-12" → "Mon, 12 Oct 2026" (dates are stored as plain YYYY-MM-DD strings)
const fmtDate = (s) => {
  if (!s) return "—";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

const fmtWhen = (s) =>
  s
    ? new Date(s).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

const calendarDays = (from, to) => {
  const [fy, fm, fd] = String(from || "").split("-").map(Number);
  const [ty, tm, td] = String(to || "").split("-").map(Number);
  if (![fy, fm, fd, ty, tm, td].every(Number.isFinite)) return 1;
  return Math.max(1, Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1);
};

export default function LeaveApprovals() {
  const { user } = useAuth();
  const { toast, refreshLeavePending, markLeaveQueueRead, employeeRevision } = useData();
  const isManager = user?.role === "manager";
  const queueHint = isManager
    ? "Your team's leave requests — approving one forwards it to HR/admin for the final decision"
    : user?.role === "hr"
      ? "All leave requests — the reporting manager acknowledges first, you give the final decision"
      : "Organization-wide queue — the reporting manager acknowledges first, you give the final decision";
  const [leaves, setLeaves] = useState([]);
  const [me, setMe] = useState(null); // own employee id — you don't decide your own request
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState("");
  const [viewing, setViewing] = useState(null); // request opened in the detail modal
  const [coverageCheck, setCoverageCheck] = useState(null); // staffing impact of a pending request

  const load = async () => {
    setLoading(true);
    try {
      const d = await api.get(`/api/leave?status=${filter}`);
      setLeaves(d.leaves);
      setMe(d.me || null);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filter, employeeRevision]);

  // When an approver opens a pending request, check the selected dates against
  // that department's coverage floor. The planner's pending count includes every
  // pending request for that date, so the result is conservative: it shows what
  // happens if this request and the other waiting requests are all approved.
  useEffect(() => {
    let cancelled = false;
    if (!viewing || viewing.status !== "pending" || viewing.deadlinePassed) {
      setCoverageCheck(null);
      return undefined;
    }

    const department = viewing.employee?.department;
    if (!department) {
      setCoverageCheck({ loading: false, error: "Employee has no department assigned." });
      return undefined;
    }

    const span = Math.min(90, calendarDays(viewing.fromDate, viewing.toDate));
    setCoverageCheck({ loading: true });
    (async () => {
      try {
        const d = await api.get(
          `/api/coverage?startDate=${encodeURIComponent(viewing.fromDate)}&days=${span}&department=${encodeURIComponent(department)}`
        );
        if (cancelled) return;
        const rows = (d.rows || []).filter(
          (r) => r.department === department && r.date >= viewing.fromDate && r.date <= viewing.toDate
        );
        const days = rows.map((r) => {
          const pendingPeople = r.pendingPeople || [];
          const includesThisRequest = pendingPeople.some(
            (p) =>
              (p.employeeCode && p.employeeCode === viewing.employee?.employeeCode) ||
              (!p.employeeCode && p.name === viewing.employee?.fullName)
          );
          const pendingRequests = Number(r.pendingRequests) || 0;
          const otherPending = Math.max(0, pendingRequests - (includesThisRequest ? 1 : 0));
          const afterAllPending = Math.max(
            0,
            r.available - pendingRequests - (includesThisRequest ? 0 : 1)
          );
          return {
            date: r.date,
            available: r.available,
            afterApproval: afterAllPending,
            required: r.minimumRequired,
            onLeave: r.onLeave,
            otherPending,
            safe: afterAllPending >= r.minimumRequired,
          };
        });
        setCoverageCheck({
          loading: false,
          department,
          days,
          minimumCoverage: rows[0]?.minimumCoverage ?? 60,
          hasOtherPending: days.some((day) => day.otherPending > 0),
          safe: days.length > 0 && days.every((day) => day.safe),
        });
      } catch (e) {
        if (!cancelled) setCoverageCheck({ loading: false, error: errorText(e) });
      }
    })();

    return () => { cancelled = true; };
  }, [viewing]);

  // Seeing the queue is an acknowledgement: refresh the actionable badge and
  // clear the corresponding "New leave request" alerts (including expired ones).
  useEffect(() => {
    refreshLeavePending();
    markLeaveQueueRead();
  }, [refreshLeavePending, markLeaveQueueRead]);

  const isOwn = (l) => me && String(l.employee?._id) === String(me);
  const isExpired = (l) => l?.status === "pending" && l?.deadlinePassed;
  // A manager acts once: after acknowledging, the request belongs to HR/admin.
  const canDecide = (l) =>
    !isOwn(l) && !isExpired(l) && l.status === "pending" && !(isManager && l.managerApproval?.status === "approved");

  // Returns true only when the decision actually went through, so the detail
  // modal stays open (showing the reason) if the server rejects the decision.
  const decide = async (id, decision, decisionNote = "") => {
    try {
      const d = await api.put(`/api/leave/${id}/decide`, { decision, note: decisionNote });
      toast(d.message);
      setRejecting(null);
      setNote("");
      setViewing(null);
      load();
      refreshLeavePending(); // keep the sidebar badge in step
      return true;
    } catch (e) {
      toastError(toast, e);
      return false;
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Leave Approvals</div>
          <div className="page-desc">{queueHint} — click a request to see why it was filed</div>
        </div>
        <div className="flex">
          {["pending", "expired", "approved", "rejected", ""].map((f) => (
            <button key={f || "all"} className={`btn ${filter === f ? "btn-primary" : "btn-outline"}`} onClick={() => setFilter(f)}>
              {f || "All"}
            </button>
          ))}
        </div>
      </div>

      {loading ? <Spinner /> : leaves.length === 0 ? (
        <EmptyState icon={CalendarDays} title={filter ? `No ${filter} requests` : "No leave requests"} hint="Nothing to review right now" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Manager</th><th></th></tr></thead>
              <tbody>
                {leaves.map((l) => (
                  <tr
                    key={l._id}
                    className={`row-clickable ${isExpired(l) ? "leave-row-expired" : ""}`}
                    title="Click to view the full request"
                    onClick={() => setViewing(l)}
                  >
                    <td><b>{l.employee?.fullName}</b><div className="small muted">{l.employee?.employeeCode} • {l.employee?.department}</div></td>
                    <td><span className="badge badge-primary">{l.type}</span></td>
                    <td>{l.fromDate} → {l.toDate}</td>
                    <td>{l.days}</td>
                    <td className="small"><div className="reason-cell">{l.reason}</div></td>
                    <td>
                      {isExpired(l) ? (
                        <div>
                          <span className="badge badge-muted">Expired</span>
                          <span className="expired-note">Leave date has passed</span>
                        </div>
                      ) : (
                        <LeaveStatusBadge
                          status={l.status}
                          approver={l.approver}
                          route={l.route}
                          managerApproval={l.managerApproval}
                        />
                      )}
                    </td>
                    <td><ManagerStageBadge managerApproval={l.managerApproval} /></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                        <button className="btn btn-sm btn-outline" title="View request details" onClick={() => setViewing(l)}>
                          <Eye size={13} />
                        </button>
                        {isOwn(l) ? (
                          <span className="small muted">Your request</span>
                        ) : isExpired(l) ? (
                          <span className="small muted">No longer actionable</span>
                        ) : (
                          canDecide(l) && (
                            <>
                              <button className="btn btn-sm btn-success" onClick={() => decide(l._id, "approve")}>
                                <Check size={13} /> {isManager ? "Forward to HR" : "Final approve"}
                              </button>
                              <button className="btn btn-sm btn-danger" onClick={() => setRejecting(l)}>Reject</button>
                            </>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request detail — the approver sees the employee's stated reason in full
          (the table only shows a two-line preview) plus the balance context. */}
      {viewing && (
        <Modal title="Leave request" onClose={() => setViewing(null)} size="large">
          <div className="flex" style={{ gap: 12 }}>
            <Avatar person={viewing.employee} size={34} fontSize={12.5} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{viewing.employee?.fullName}</div>
              <div className="small muted">
                {[viewing.employee?.employeeCode, viewing.employee?.designation, viewing.employee?.department].filter(Boolean).join(" • ")}
              </div>
            </div>
            <div style={{ marginLeft: "auto" }}>
              {isExpired(viewing)
                ? <span className="badge badge-muted">Expired</span>
                : <LeaveStatusBadge
                    status={viewing.status}
                    approver={viewing.approver}
                    route={viewing.route}
                    managerApproval={viewing.managerApproval}
                  />}
            </div>
          </div>

          {isExpired(viewing) && (
            <div className="reason-box note mt-2">
              The requested leave was due to start on {fmtDate(viewing.fromDate)}. That date has passed, so this request can no longer be approved or rejected.
            </div>
          )}

          <div className="detail-grid" style={{ marginTop: 16 }}>
            <div className="detail-card">
              <div className="detail-row"><span className="k">Leave type</span><span className="v cap">{viewing.type}</span></div>
              <div className="detail-row"><span className="k">From</span><span className="v">{fmtDate(viewing.fromDate)}</span></div>
              <div className="detail-row"><span className="k">To</span><span className="v">{fmtDate(viewing.toDate)}</span></div>
              <div className="detail-row"><span className="k">Working days</span><span className="v">{viewing.days}</span></div>
              <div className="detail-row"><span className="k">Requested on</span><span className="v">{fmtWhen(viewing.createdAt)}</span></div>
              <div className="detail-row">
                <span className="k">Manager approval</span>
                <span className="v">
                  {viewing.managerApproval?.status === "approved"
                    ? `Approved${viewing.managerApproval.decidedBy?.name ? ` by ${viewing.managerApproval.decidedBy.name}` : ""}${viewing.managerApproval.decidedAt ? ` · ${fmtWhen(viewing.managerApproval.decidedAt)}` : ""}`
                    : viewing.managerApproval?.status === "rejected"
                      ? `Rejected${viewing.managerApproval.decidedBy?.name ? ` by ${viewing.managerApproval.decidedBy.name}` : ""}`
                      : viewing.managerApproval?.status === "not_required"
                        ? "Not required — no reporting manager"
                        : `Awaiting ${viewing.managerApproval?.manager?.name || "the reporting manager"}`}
                </span>
              </div>
              {viewing.decidedAt && (
                <div className="detail-row"><span className="k">Decided on</span><span className="v">{fmtWhen(viewing.decidedAt)}</span></div>
              )}
              {viewing.approver?.name && (
                <div className="detail-row"><span className="k">Decided by</span><span className="v">{viewing.approver.name}</span></div>
              )}
            </div>

            <div className="detail-card">
              <div className="small muted mb-1">Leave balance</div>
              {viewing.employee?.leaveBalances ? (
                LEAVE_TYPES.map((t) => (
                  <div key={t} className={`detail-row ${t === viewing.type ? "is-requested" : ""}`}>
                    <span className="k cap">{t}</span>
                    <span className="v">
                      {viewing.employee.leaveBalances[t] ?? 0} days
                      {t === viewing.type ? ` · ${viewing.days} requested` : ""}
                    </span>
                  </div>
                ))
              ) : (
                <div className="small muted">Balance unavailable</div>
              )}
            </div>
          </div>

          {coverageCheck && (
            <div
              className={`alert ${
                coverageCheck.loading
                  ? ""
                  : coverageCheck.error || coverageCheck.days?.length === 0
                    ? "alert-warn"
                    : coverageCheck.safe
                      ? "alert-success"
                      : "alert-warn"
              }`}
              style={{ marginTop: 16, marginBottom: 0 }}
            >
              <div className="flex" style={{ alignItems: "flex-start", gap: 9 }}>
                {coverageCheck.loading ? (
                  <Spinner />
                ) : coverageCheck.safe ? (
                  <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b className="small" style={{ display: "block" }}>
                    {coverageCheck.loading
                      ? "Checking department coverage…"
                      : coverageCheck.error
                        ? "Coverage check unavailable"
                        : coverageCheck.days?.length === 0
                          ? "No coverage data for these dates"
                          : coverageCheck.safe
                            ? coverageCheck.hasOtherPending
                              ? "Safe to approve — coverage holds with other pending leave"
                              : "Safe to approve — department coverage is maintained"
                            : coverageCheck.hasOtherPending
                              ? "Approval would leave coverage below minimum with other pending leave"
                              : "Approval would create a staffing gap"}
                  </b>
                  {!coverageCheck.loading && coverageCheck.days?.length > 0 && (
                    <>
                      <div className="small" style={{ marginTop: 3 }}>
                        {coverageCheck.department} · {coverageCheck.minimumCoverage}% minimum · includes all pending leave on these dates
                      </div>
                      <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
                        {coverageCheck.days.map((d) => (
                          <div key={d.date} className="flex-between" style={{ gap: 10 }}>
                            <span className="small" style={{ minWidth: 104 }}>{fmtDate(d.date)}</span>
                            <span className="small" style={{ flex: 1 }}>
                              {d.available} available now → <b>{d.afterApproval}</b> if all pending approved · {d.required} required
                              {d.otherPending > 0 ? ` · ${d.otherPending} other pending` : ""}
                              {d.onLeave > 0 ? ` · ${d.onLeave} already away` : ""}
                            </span>
                            <span className={`badge ${d.safe ? "badge-success" : "badge-danger"}`}>
                              {d.safe ? "OK" : "Gap"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {!coverageCheck.loading && coverageCheck.error && (
                    <div className="small" style={{ marginTop: 3 }}>{coverageCheck.error}</div>
                  )}
                  {!coverageCheck.loading && !coverageCheck.error && coverageCheck.days?.length === 0 && (
                    <div className="small" style={{ marginTop: 3 }}>The selected dates contain no working days.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          <b className="small" style={{ display: "block", marginTop: 18 }}>Reason for the request</b>
          <div className="reason-box mt-1">{viewing.reason || "No reason provided"}</div>

          {viewing.managerApproval?.note && (
            <>
              <b className="small" style={{ display: "block", marginTop: 16 }}>Manager's note</b>
              <div className="reason-box mt-1 note">{viewing.managerApproval.note}</div>
            </>
          )}

          {viewing.decisionNote && (
            <>
              <b className="small" style={{ display: "block", marginTop: 16 }}>Final approver's note</b>
              <div className="reason-box mt-1 note">{viewing.decisionNote}</div>
            </>
          )}

          {!isManager && viewing.status === "pending" && !isExpired(viewing) && viewing.managerApproval?.status === "pending" && (
            <div className="reason-box note mt-2">
              The reporting manager has not acknowledged this request yet. Your decision as{" "}
              {user?.role === "admin" ? "an administrator" : "HR"} is final and settles it without the
              manager stage.
            </div>
          )}

          {canDecide(viewing) ? (
            <div className="flex" style={{ gap: 8, marginTop: 20 }}>
              <button className="btn btn-success" onClick={() => decide(viewing._id, "approve")}>
                <Check size={14} /> {isManager ? "Approve & forward to HR" : "Give final approval"}
              </button>
              <button className="btn btn-danger" onClick={() => { setRejecting(viewing); setViewing(null); }}><X size={14} /> Reject…</button>
            </div>
          ) : (
            <div className="small muted mt-1 flex" style={{ marginTop: 16, gap: 6 }}>
              <Clock size={13} />
              {isExpired(viewing)
                ? "Deadline passed — this request can no longer be approved or rejected."
                : isOwn(viewing)
                  ? "This is your own request — someone else has to decide it."
                  : isManager && viewing.managerApproval?.status === "approved"
                    ? "You approved this request — it is now waiting for HR/admin final approval."
                    : "This request has already been decided."}
            </div>
          )}
        </Modal>
      )}

      {rejecting && (
        <Modal title="Reject leave request" onClose={() => setRejecting(null)}>
          <p className="small muted mb-2">Rejecting <b>{rejecting.employee?.fullName}</b>'s {rejecting.type} leave ({rejecting.days}d).</p>
          <div className="reason-box mb-2">{rejecting.reason}</div>
          <div className="field">
            <label className="label">Note to employee (optional)</label>
            <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month-end crunch — please reschedule" />
          </div>
          <button className="btn btn-danger btn-block" onClick={() => decide(rejecting._id, "reject", note)}>Confirm rejection</button>
        </Modal>
      )}
    </div>
  );
}
