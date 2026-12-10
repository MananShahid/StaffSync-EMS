import { useEffect, useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Modal, Spinner, EmptyState, LeaveStatusBadge } from "../components/ui.jsx";

export default function MyLeaves() {
  const { toast, refreshNotifications } = useData();
  const [leaves, setLeaves] = useState([]);
  const [balances, setBalances] = useState({});
  const [loading, setLoading] = useState(true);
  const [showApply, setShowApply] = useState(false);
  const [form, setForm] = useState({ type: "annual", fromDate: "", toDate: "", reason: "" });
  const [busy, setBusy] = useState(false);

  const load = async (isAlive) => {
    try {
      const [l, b] = await Promise.all([api.get("/api/leave/me"), api.get("/api/leave/balances")]);
      if (isAlive && !isAlive()) return;
      setLeaves(l.leaves);
      setBalances(b.balances || {});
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

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api.post("/api/leave", form);
      toast(d.message);
      setShowApply(false);
      setForm({ type: "annual", fromDate: "", toDate: "", reason: "" });
      load();
      refreshNotifications();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id) => {
    try {
      const d = await api.put(`/api/leave/${id}/cancel`);
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">My Leaves</div>
          <div className="page-desc">Request time off and track approvals</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowApply(true)}><Plus size={16} /> Apply for leave</button>
      </div>

      <div className="balance-cards mb-2">
        {["annual", "sick", "casual", "unpaid"].map((type) => (
          <div className="balance-card" key={type}>
            <div className="balance-num">{balances[type] ?? 0}</div>
            <div className="balance-type">{type} leave</div>
          </div>
        ))}
      </div>

      {leaves.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No leave requests yet" hint="Apply for your first leave using the button above" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {leaves.map((l) => (
                  <tr key={l._id} className={l.status === "pending" && l.deadlinePassed ? "leave-row-expired" : ""}>
                    <td><span className="badge badge-primary">{l.type}</span></td>
                    <td>{l.fromDate} → {l.toDate}</td>
                    <td>{l.days}</td>
                    <td className="small">{l.reason}</td>
                    <td>
                      {l.status === "pending" && l.deadlinePassed ? (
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
                    <td>
                      {l.status === "pending" && (
                        <button className="btn btn-sm btn-danger" onClick={() => cancel(l._id)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showApply && (
        <Modal title="Apply for leave" onClose={() => setShowApply(false)}>
          <form onSubmit={submit}>
            <div className="field">
              <label className="label">Leave type</label>
              <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="annual">Annual ({balances.annual ?? 0} left)</option>
                <option value="sick">Sick ({balances.sick ?? 0} left)</option>
                <option value="casual">Casual ({balances.casual ?? 0} left)</option>
                <option value="unpaid">Unpaid</option>
                <option value="other">Other (unpaid)</option>
              </select>
            </div>
            <div className="form-row">
              <div className="field"><label className="label">From *</label><input className="input" type="date" required min={new Date().toISOString().slice(0, 10)} value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} /></div>
              <div className="field"><label className="label">To *</label><input className="input" type="date" required min={form.fromDate || new Date().toISOString().slice(0, 10)} value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} /></div>
            </div>
            <div className="field">
              <label className="label">Reason *</label>
              <textarea className="textarea" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Briefly explain the reason..." />
            </div>
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Submitting..." : "Submit request"}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
