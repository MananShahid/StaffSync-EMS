import { useEffect, useState } from "react";
import { FileWarning, Send, Shield, FileText } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, Modal } from "../components/ui.jsx";

const CATEGORIES = [
  { value: "workplace-culture", label: "Workplace culture" },
  { value: "harassment", label: "Harassment" },
  { value: "discrimination", label: "Discrimination" },
  { value: "manager-issue", label: "Manager issue" },
  { value: "payroll-salary", label: "Payroll / salary" },
  { value: "attendance-leaves", label: "Attendance / leaves" },
  { value: "facility-safety", label: "Facility / safety" },
  { value: "policy", label: "Policy" },
  { value: "other", label: "Other" },
];

const STATUS_LABEL = {
  submitted: "Submitted",
  acknowledged: "Acknowledged",
  "under-review": "Under review",
  resolved: "Resolved",
  closed: "Closed",
};

const WORKFLOW = ["acknowledged", "under-review", "resolved", "closed"];

const EMPTY_FORM = {
  category: "",
  title: "",
  description: "",
  confidential: false,
  relatedReportId: "",
};

const isApprover = (user) => ["admin", "hr"].includes(user?.role);

export default function Complaints() {
  const { user } = useAuth();
  const { toast } = useData();

  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [reports, setReports] = useState([]);

  const [myOpen, setMyOpen] = useState(false);
  const [myComplaints, setMyComplaints] = useState([]);
  const [myLoading, setMyLoading] = useState(true);

  const [adminList, setAdminList] = useState([]);
  const [adminLoading, setAdminLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [detail, setDetail] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadReports = async () => {
    try {
      const d = await api.get("/api/progress/mine");
      setReports(d.reports || []);
    } catch {
      setReports([]);
    }
  };

  const loadMy = async () => {
    try {
      const d = await api.get("/api/complaints/me");
      setMyComplaints(d.complaints || []);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setMyLoading(false);
    }
  };

  const loadAdmin = async () => {
    if (!isApprover(user)) return;
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const d = await api.get(`/api/complaints${q}`);
      setAdminList(d.complaints || []);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setAdminLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
    loadMy();
    loadAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.category || !form.title.trim() || !form.description.trim()) return;
    setSubmitting(true);
    try {
      const d = await api.post("/api/complaints", {
        category: form.category,
        title: form.title.trim(),
        description: form.description.trim(),
        confidential: form.confidential,
        relatedReportId: form.relatedReportId || undefined,
      });
      toast(d.message, "success");
      setForm(EMPTY_FORM);
      await loadMy();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id, status, internalNotes) => {
    setUpdating(true);
    try {
      const d = await api.put(`/api/complaints/${id}`, { status, internalNotes });
      toast(d.message, "success");
      setDetail(null);
      await loadAdmin();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setUpdating(false);
    }
  };

  const openDetail = (c) =>
    setDetail({ id: c._id, title: c.title, status: c.status, notes: c.internalNotes || "" });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">
            {isApprover(user) ? "Complaints & Grievances" : "Submit a Complaint"}
          </div>
          <div className="page-desc">
            {isApprover(user)
              ? "Review and manage employee complaints and grievances."
              : "Raise a workplace concern confidentially. Admin and HR will review it."}
          </div>
        </div>
        {isApprover(user) && (
          <select
            className="input"
            style={{ width: 180 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        )}
      </div>

      {/* Employee: submit form */}
      {!isApprover(user) && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-head">
            <h3 className="card-title"><FileWarning size={15} /> Raise a concern</h3>
            <p className="muted small" style={{ margin: 0 }}>
              Your complaint is stored securely. Acknowledge, review, resolve and closure
              updates appear in your notifications.
            </p>
          </div>

          <form onSubmit={submit} className="form-grid">
            <div>
              <label className="field-label">Category</label>
              <select
                className="input"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                <option value="">Select a category</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Short title</label>
              <input
                className="input"
                placeholder="e.g. Unfair workload allocation"
                value={form.title}
                maxLength={200}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <label className="field-label">Description</label>
              <textarea
                className="textarea"
                rows={5}
                placeholder="Describe what happened, when, and who was involved. Be as specific as you can."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
              <div className="muted small mt-1">{form.description.length}/2000 characters</div>
            </div>

            <div>
              <label className="field-label">Related progress report (optional)</label>
              <select
                className="input"
                value={form.relatedReportId}
                onChange={(e) => setForm((f) => ({ ...f, relatedReportId: e.target.value }))}
              >
                <option value="">No related report</option>
                {reports.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.period} - {r.source === "gemini" ? "AI summary" : "Rule based"}
                  </option>
                ))}
              </select>
              <div className="muted small mt-1">
                Attach a progress report if this complaint relates to a recent review.
              </div>
            </div>

            <div>
              <label className="field-label" style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={form.confidential}
                  onChange={(e) => setForm((f) => ({ ...f, confidential: e.target.checked }))}
                />
                Submit confidentially
              </label>
              <div className="muted small mt-1">
                Flagged as confidential for the review record.
              </div>
            </div>

            <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setMyOpen(true)}>
                View my complaints
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !form.category || !form.title.trim() || !form.description.trim()}
              >
                <Send size={15} /> {submitting ? "Submitting..." : "Submit complaint"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Employee: my complaints */}
      {!isApprover(user) && myOpen && (
        <Modal title="My complaints" onClose={() => setMyOpen(false)} size="medium">
          {myLoading ? (
            <Spinner />
          ) : myComplaints.length === 0 ? (
            <EmptyState
              icon={FileWarning}
              title="No complaints yet"
              hint="Your submitted complaints will appear here."
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "4px 4px 12px" }}>
              {myComplaints.map((c) => (
                <div key={c._id} className="card" style={{ padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.title}</div>
                      <div className="small muted" style={{ marginTop: 2 }}>
                        {CATEGORIES.find((cat) => cat.value === c.category)?.label || c.category}
                        {" | "}
                        {c.confidential ? "Confidential" : "Standard"}
                      </div>
                    </div>
                    <span className={`badge ${c.status === "resolved" || c.status === "closed" ? "badge-success" : "badge-warning"}`}>
                      {STATUS_LABEL[c.status] || c.status}
                    </span>
                  </div>
                  <p className="small muted" style={{ marginTop: 6 }}>{c.description}</p>
                  {c.internalNotes && (
                    <div className="small" style={{ marginTop: 6 }}>
                      <b>HR response:</b> {c.internalNotes}
                    </div>
                  )}
                  <div className="small muted" style={{ marginTop: 6 }}>
                    Submitted {new Date(c.createdAt).toLocaleDateString()}
                    {c.resolvedAt ? ` | Resolved ${new Date(c.resolvedAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Admin/HR: complaints list */}
      {isApprover(user) && (
        <div className="card" style={{ marginTop: 18, padding: 0 }}>
          <div style={{ padding: "14px 18px 0" }}>
            <h3 className="card-title"><Shield size={15} /> Complaints to review - {adminList.length}</h3>
          </div>
          {adminLoading ? (
            <Spinner />
          ) : adminList.length === 0 ? (
            <EmptyState icon={Shield} title="No complaints" hint="No complaints match the current filter." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "4px 4px 12px" }}>
              {adminList.map((c) => (
                <div key={c._id} className="card" style={{ padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.title}</div>
                      <div className="small muted" style={{ marginTop: 2 }}>
                        {c.employeeName} ({c.employeeCode})
                        {" | "}
                        {CATEGORIES.find((cat) => cat.value === c.category)?.label || c.category}
                        {" | "}
                        {c.confidential ? "Confidential" : "Standard"}
                      </div>
                      <p className="small muted" style={{ marginTop: 6 }}>{c.description}</p>
                      <div className="small muted" style={{ marginTop: 4 }}>
                        Submitted {new Date(c.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <span className={`badge ${c.status === "resolved" || c.status === "closed" ? "badge-success" : "badge-warning"}`}>
                      {STATUS_LABEL[c.status] || c.status}
                    </span>
                  </div>

                  {c.internalNotes && (
                    <div className="card" style={{ background: "var(--bg)", marginTop: 10, padding: 10, border: "1px dashed var(--border)" }}>
                      <div className="small" style={{ color: "var(--muted)", fontWeight: 600, marginBottom: 2 }}>Internal notes</div>
                      <div className="small">{c.internalNotes}</div>
                    </div>
                  )}

                  {c.status !== "resolved" && c.status !== "closed" && (
                    <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {WORKFLOW.map((s) => (
                        <button
                          key={s}
                          className={`btn btn-sm ${c.status === s ? "btn-primary" : "btn-outline"}`}
                          onClick={() => updateStatus(c._id, s, c.internalNotes || undefined)}
                          disabled={updating}
                        >
                          {STATUS_LABEL[s]}
                        </button>
                      ))}
                      <button className="btn btn-outline btn-sm" onClick={() => openDetail(c)}>
                        <FileText size={13} /> Status &amp; notes
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin/HR: single detail modal */}
      {detail && (
        <Modal title={`Complaint: ${detail.title}`} onClose={() => setDetail(null)} size="small">
          <label className="field-label">Status</label>
          <select
            className="input"
            style={{ width: "100%", marginBottom: 10 }}
            value={detail.status}
            onChange={(e) => setDetail((d) => ({ ...d, status: e.target.value }))}
          >
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <label className="field-label">Internal notes (visible only to admin/HR)</label>
          <textarea
            className="textarea"
            rows={4}
            style={{ width: "100%", marginBottom: 10 }}
            placeholder="Actions taken, follow-up owner, resolution summary..."
            value={detail.notes}
            onChange={(e) => setDetail((d) => ({ ...d, notes: e.target.value }))}
          />

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn btn-outline" onClick={() => setDetail(null)}>Cancel</button>
            <button
              className="btn btn-primary"
              disabled={updating}
              onClick={() => updateStatus(detail.id, detail.status, detail.notes)}
            >
              Save
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
