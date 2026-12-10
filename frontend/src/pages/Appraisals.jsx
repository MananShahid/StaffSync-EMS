import { useEffect, useState } from "react";
import { FileText, Send, CalendarCheck, CheckCircle2 } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, Modal } from "../components/ui.jsx";

const STATUS_LABEL = {
  submitted: "Submitted",
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
};

const isApprover = (user) => ["admin", "hr", "manager"].includes(user?.role);

const emptyForm = () => ({
  report: "",
  reportPeriod: "",
  selfAssessment: "",
  requestedMeetingDate: "",
});

const statusBadge = (status) =>
  status === "completed" ? "badge-success" : status === "cancelled" ? "badge-muted" : "badge-warning";

export default function Appraisals() {
  const { user } = useAuth();
  const { toast } = useData();

  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [reports, setReports] = useState([]);

  const [myOpen, setMyOpen] = useState(false);
  const [myAppraisals, setMyAppraisals] = useState([]);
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
      const d = await api.get("/api/appraisals/me");
      setMyAppraisals(d.filings || []);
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
      const d = await api.get(`/api/appraisals${q}`);
      setAdminList(d.filings || []);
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

  // The meeting date input has min=today, so a period's first day must not be
  // pre-filled when it is already in the past (that would block form submit).
  const selectReport = (id) => {
    const report = reports.find((r) => r._id === id);
    const proposed = report?.period ? `${report.period}-01` : "";
    const today = new Date().toISOString().slice(0, 10);
    setForm((f) => ({
      ...f,
      report: id,
      reportPeriod: report?.period || "",
      requestedMeetingDate: proposed && proposed >= today ? proposed : "",
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.report) {
      toast("Select a progress report to base this appraisal on", "error");
      return;
    }
    setSubmitting(true);
    try {
      const d = await api.post("/api/appraisals", {
        report: form.report,
        reportPeriod: form.reportPeriod,
        selfAssessment: form.selfAssessment.trim(),
        requestedMeetingDate: form.requestedMeetingDate || undefined,
      });
      toast(d.message, "success");
      setForm(emptyForm());
      await loadMy();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id, payload) => {
    setUpdating(true);
    try {
      const d = await api.put(`/api/appraisals/${id}`, payload);
      toast(d.message, "success");
      setDetail(null);
      await loadAdmin();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setUpdating(false);
    }
  };

  const openDetail = (a) =>
    setDetail({
      id: a._id,
      title: `${a.employee?.fullName || a.employeeName || "Employee"} - ${a.report?.period || a.reportPeriod}`,
      status: a.status,
      meetingDate: a.requestedMeetingDate || "",
      notes: a.approverNotes || "",
    });

  const selectedReport = reports.find((r) => r._id === form.report);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">
            {isApprover(user) ? "Appraisal Requests" : "Request an Appraisal"}
          </div>
          <div className="page-desc">
            {isApprover(user)
              ? "Review and manage employee appraisal requests raised from their progress reports."
              : "Request a performance appraisal session based on one of your generated progress reports."}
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
            <h3 className="card-title"><FileText size={15} /> Choose a progress report</h3>
            <p className="muted small" style={{ margin: 0 }}>
              Base your appraisal request on a generated progress report, add an optional
              self-assessment, and propose a meeting date.
            </p>
          </div>

          {reports.length === 0 ? (
            <div className="muted" style={{ padding: "12px 16px" }}>
              No progress reports yet. Generate one from the{" "}
              <a href="/app/progress" style={{ color: "var(--primary)" }}>Progress Reports</a> page first.
            </div>
          ) : (
            <form onSubmit={submit} className="form-grid">
              <div>
                <label className="field-label">Progress report</label>
                <select
                  className="input"
                  value={form.report}
                  onChange={(e) => selectReport(e.target.value)}
                >
                  <option value="">Select a report</option>
                  {reports.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.period} - {r.source === "gemini" ? "AI summary" : "Rule based"}
                    </option>
                  ))}
                </select>
                {selectedReport && (
                  <div className="muted small mt-1">
                    Report period: <b>{selectedReport.period}</b>
                    {selectedReport.summary
                      ? ` | ${selectedReport.summary.slice(0, 120)}`
                      : ""}
                  </div>
                )}
              </div>

              <div>
                <label className="field-label">Requested meeting date</label>
                <input
                  className="input"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={form.requestedMeetingDate}
                  onChange={(e) => setForm((f) => ({ ...f, requestedMeetingDate: e.target.value }))}
                />
                <div className="muted small mt-1">Optional proposed date for the appraisal meeting.</div>
              </div>

              <div style={{ gridColumn: "1 / -1" }}>
                <label className="field-label">Self-assessment (optional)</label>
                <textarea
                  className="textarea"
                  rows={4}
                  placeholder="What went well, what you want to improve, what support you need..."
                  value={form.selfAssessment}
                  onChange={(e) => setForm((f) => ({ ...f, selfAssessment: e.target.value }))}
                  maxLength={2000}
                />
                <div className="muted small mt-1">{form.selfAssessment.length}/2000</div>
              </div>

              <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setMyOpen(true)}>
                  View my requests
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting || !form.report}
                >
                  <Send size={15} /> {submitting ? "Submitting..." : "Submit appraisal request"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Employee: my appraisal requests */}
      {!isApprover(user) && myOpen && (
        <Modal title="My appraisal requests" onClose={() => setMyOpen(false)} size="medium">
          {myLoading ? (
            <Spinner />
          ) : myAppraisals.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No requests yet"
              hint="Your appraisal requests will appear here."
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "4px 4px 12px" }}>
              {myAppraisals.map((a) => (
                <div key={a._id} className="card" style={{ padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>Progress report: {a.reportPeriod}</div>
                      <div className="small muted" style={{ marginTop: 2 }}>
                        Submitted {new Date(a.createdAt).toLocaleDateString()}
                      </div>
                      {a.requestedMeetingDate && (
                        <div className="small muted" style={{ marginTop: 2 }}>
                          <CalendarCheck size={12} /> Requested meeting: {a.requestedMeetingDate}
                        </div>
                      )}
                    </div>
                    <span className={`badge ${statusBadge(a.status)}`}>
                      {STATUS_LABEL[a.status] || a.status}
                    </span>
                  </div>
                  {a.selfAssessment && (
                    <p className="small muted" style={{ marginTop: 6 }}>{a.selfAssessment}</p>
                  )}
                  {a.approverNotes && (
                    <div className="card" style={{ background: "var(--bg)", marginTop: 8, padding: 10, border: "1px dashed var(--border)" }}>
                      <div className="small" style={{ color: "var(--muted)", fontWeight: 600, marginBottom: 2 }}>
                        Approver notes
                      </div>
                      <div className="small">{a.approverNotes}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Approver: appraisal requests list */}
      {isApprover(user) && (
        <div className="card" style={{ marginTop: 18, padding: 0 }}>
          <div style={{ padding: "14px 18px 0" }}>
            <h3 className="card-title"><FileText size={15} /> Appraisal requests - {adminList.length}</h3>
          </div>
          {adminLoading ? (
            <Spinner />
          ) : adminList.length === 0 ? (
            <EmptyState icon={FileText} title="No appraisal requests" hint="No requests match the current filter." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "4px 4px 12px" }}>
              {adminList.map((a) => {
                const emp = a.employee;
                const report = a.report;
                return (
                  <div key={a._id} className="card" style={{ padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {emp ? `${emp.fullName} (${emp.employeeCode})` : a.employeeName || "Unknown employee"}
                        </div>
                        <div className="small muted" style={{ marginTop: 2 }}>
                          Progress report: {report?.period || a.reportPeriod || "-"}
                          {" | "}
                          {report?.source === "gemini" ? "AI summary" : "Rule based"}
                        </div>
                        {report?.summary && (
                          <p className="small muted" style={{ marginTop: 4 }}>
                            {report.summary.slice(0, 160)}
                          </p>
                        )}
                        {a.selfAssessment && (
                          <p className="small muted" style={{ marginTop: 4 }}>
                            <b>Self-assessment:</b> {a.selfAssessment}
                          </p>
                        )}
                        {a.requestedMeetingDate && (
                          <div className="small muted" style={{ marginTop: 2 }}>
                            <CalendarCheck size={12} /> Requested meeting: {a.requestedMeetingDate}
                          </div>
                        )}
                        <div className="small muted" style={{ marginTop: 4 }}>
                          Submitted {new Date(a.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <span className={`badge ${statusBadge(a.status)}`}>
                        {STATUS_LABEL[a.status] || a.status}
                      </span>
                    </div>

                    {a.approverNotes && (
                      <div className="card" style={{ background: "var(--bg)", marginTop: 8, padding: 10, border: "1px dashed var(--border)" }}>
                        <div className="small" style={{ color: "var(--muted)", fontWeight: 600, marginBottom: 2 }}>
                          Approver notes
                        </div>
                        <div className="small">{a.approverNotes}</div>
                      </div>
                    )}

                    {a.status === "completed" && a.completedAt && (
                      <div className="small muted" style={{ marginTop: 6 }}>
                        <CheckCircle2 size={12} /> Completed on {new Date(a.completedAt).toLocaleDateString()}
                      </div>
                    )}

                    {a.status !== "completed" && a.status !== "cancelled" && (
                      <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          className="btn btn-sm btn-outline"
                          disabled={updating}
                          onClick={() =>
                            updateStatus(a._id, {
                              status: "scheduled",
                              scheduledMeetingDate: a.requestedMeetingDate || undefined,
                            })
                          }
                        >
                          <CalendarCheck size={13} /> Schedule
                        </button>
                        <button
                          className="btn btn-sm btn-outline"
                          disabled={updating}
                          onClick={() => updateStatus(a._id, { status: "completed" })}
                        >
                          <CheckCircle2 size={13} /> Mark complete
                        </button>
                        <button
                          className="btn btn-sm btn-outline"
                          disabled={updating}
                          onClick={() => updateStatus(a._id, { status: "cancelled" })}
                        >
                          Cancel
                        </button>
                        <button className="btn btn-sm btn-outline" onClick={() => openDetail(a)}>
                          <FileText size={13} /> Schedule &amp; notes
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Approver: single detail modal */}
      {detail && (
        <Modal title={detail.title} onClose={() => setDetail(null)} size="small">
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

          <label className="field-label">Meeting date</label>
          <input
            className="input"
            type="date"
            style={{ width: "100%", marginBottom: 10 }}
            value={detail.meetingDate}
            onChange={(e) => setDetail((d) => ({ ...d, meetingDate: e.target.value }))}
          />

          <label className="field-label">Approver notes</label>
          <textarea
            className="textarea"
            rows={3}
            style={{ width: "100%", marginBottom: 12 }}
            placeholder="Feedback after the appraisal meeting..."
            value={detail.notes}
            onChange={(e) => setDetail((d) => ({ ...d, notes: e.target.value }))}
          />

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn btn-outline" onClick={() => setDetail(null)}>Cancel</button>
            <button
              className="btn btn-primary"
              disabled={updating}
              onClick={() =>
                updateStatus(detail.id, {
                  status: detail.status,
                  approverNotes: detail.notes,
                  scheduledMeetingDate: detail.meetingDate || undefined,
                })
              }
            >
              Save
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
