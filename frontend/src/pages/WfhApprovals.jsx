import { useEffect, useState } from "react";
import { Home, Check, X } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, StatusBadge, ManagerStageBadge, Modal } from "../components/ui.jsx";

const dayOf = (dateStr) =>
  new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export default function WfhApprovals() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();
  const [requests, setRequests] = useState([]);
  const [me, setMe] = useState(null); // own employee id — you don't decide your own request
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState("");

  const isManager = user?.role === "manager";

  const load = async () => {
    setLoading(true);
    try {
      const d = await api.get(`/api/attendance/wfh${filter ? `?status=${filter}` : ""}`);
      setRequests(d.requests || []);
      setMe(d.me || null);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filter, employeeRevision]);

  const isOwn = (r) => me && String(r.employee?._id) === String(me);
  const canDecide = (r) =>
    !isOwn(r) && r.status === "pending" && !(isManager && r.managerApproval?.status === "approved");

  const decide = async (id, decision, decisionNote = "") => {
    try {
      const d = await api.put(`/api/attendance/wfh/${id}/decide`, { decision, note: decisionNote });
      toast(d.message);
      setRejecting(null);
      setNote("");
      load();
    } catch (e) {
      toastError(toast, e);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">WFH Approvals</div>
          <div className="page-desc">
            {isManager
              ? "Approve a team request to forward it to HR/admin for the final decision"
              : "Manager acknowledgements land here — HR/admin give the final approval"}
          </div>
        </div>
        <div className="flex">
          {["pending", "approved", "rejected", ""].map((f) => (
            <button
              key={f || "all"}
              className={`btn ${filter === f ? "btn-primary" : "btn-outline"}`}
              onClick={() => setFilter(f)}
            >
              {f || "All"}
            </button>
          ))}
        </div>
      </div>

      {loading ? <Spinner /> : requests.length === 0 ? (
        <EmptyState
          icon={Home}
          title={`No ${filter || ""} WFH requests`}
          hint="Nothing to review right now"
        />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Reason</th>
                  <th>Manager</th>
                  <th>Status</th>
                  <th>Decided by</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <b>{r.employee?.fullName}</b>
                      <div className="small muted">
                        {r.employee?.employeeCode} • {r.employee?.department}
                      </div>
                    </td>
                    <td>{dayOf(r.date)}</td>
                    <td className="small" style={{ maxWidth: 260 }}>{r.reason}</td>
                    <td><ManagerStageBadge managerApproval={r.managerApproval} /></td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.status === "pending" && r.managerApproval?.status === "approved" && (
                        <div className="small muted">Awaiting HR/Admin</div>
                      )}
                    </td>
                    <td className="small muted">
                      {r.decidedBy?.name || "—"}
                      {r.decisionNote ? <div>{r.decisionNote}</div> : null}
                    </td>
                    <td>
                      {isOwn(r) ? (
                        <span className="small muted">Your request</span>
                      ) : (
                        canDecide(r) && (
                          <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                            <button className="btn btn-sm btn-success" onClick={() => decide(r._id, "approve")}>
                              <Check size={13} /> {isManager ? "Forward to HR" : "Final approve"}
                            </button>
                            <button className="btn btn-sm btn-danger" onClick={() => setRejecting(r)}>
                              <X size={13} /> Reject
                            </button>
                          </div>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rejecting && (
        <Modal title="Reject work-from-home request" onClose={() => setRejecting(null)}>
          <p className="small muted mb-2">
            Rejecting <b>{rejecting.employee?.fullName}</b>'s WFH request for{" "}
            <b>{dayOf(rejecting.date)}</b>. Their attendance for that day reverts to present,
            and the request ends without going to HR/admin.
          </p>
          <div className="field">
            <label className="label">Note to employee (optional)</label>
            <textarea
              className="textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. On-site client visit that day — please come in"
            />
          </div>
          <button className="btn btn-danger btn-block" onClick={() => decide(rejecting._id, "reject", note)}>
            Confirm rejection
          </button>
        </Modal>
      )}
    </div>
  );
}
