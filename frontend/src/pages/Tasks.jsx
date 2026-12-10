import { useEffect, useRef, useState } from "react";
import { ClipboardList, Plus, Trash2, CheckCircle2, History, Sparkles } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { Avatar, Modal, Spinner, EmptyState } from "../components/ui.jsx";

export const PRIORITY_BADGE = {
  low: "badge-muted",
  medium: "badge-info",
  high: "badge-warning",
  urgent: "badge-danger",
};

export const STATUS_LABEL = { todo: "To do", "in-progress": "In progress", review: "In review", completed: "Completed" };

const EMPTY_TASK = {
  title: "",
  description: "",
  assignedTo: "",
  priority: "medium",
  dueDate: "",
  requiredSkills: "",
  overrideReason: "",
};

// Completed work is always 100%, even if it was stored before sign-off
// normalized the task's last reported progress.
export const taskProgress = (task) =>
  task?.status === "completed" ? 100 : task?.progress || 0;

export default function Tasks() {
  const { toast, employeeRevision } = useData();
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState(EMPTY_TASK);
  const [recommendations, setRecommendations] = useState([]);
  const [recLoading, setRecLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [historyTask, setHistoryTask] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = async (isAlive) => {
    try {
      const [t, p] = await Promise.all([api.get("/api/tasks"), api.get("/api/tasks/employees")]);
      if (isAlive && !isAlive()) return;
      setTasks(t.tasks);
      setPeople(p.users);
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
  }, [employeeRevision]);

  // Only the newest recommendations reply may update the list.
  const recRunRef = useRef(0);
  const fetchRecommendations = async (draft = form) => {
    const run = ++recRunRef.current;
    setRecLoading(true);
    try {
      const params = new URLSearchParams();
      if (draft.requiredSkills?.trim()) params.set("requiredSkills", draft.requiredSkills.trim());
      if (draft.dueDate) params.set("dueDate", draft.dueDate);
      const d = await api.get(`/api/tasks/recommendations?${params.toString()}`);
      if (run !== recRunRef.current) return;
      setRecommendations(d.recommendations || []);
    } catch (e) {
      if (run !== recRunRef.current) return;
      setRecommendations([]);
      toastError(toast, e);
    } finally {
      if (run === recRunRef.current) setRecLoading(false);
    }
  };

  const openNew = () => {
    const next = { ...EMPTY_TASK };
    setForm(next);
    setRecommendations([]);
    setShowAdd(true);
    fetchRecommendations(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    const topRecommendation = recommendations[0];
    const needsOverrideReason =
      topRecommendation &&
      form.assignedTo &&
      String(form.assignedTo) !== String(topRecommendation.userId);
    if (needsOverrideReason && !form.overrideReason.trim()) return;
    setBusy(true);
    try {
      const match = recommendations.find((r) => String(r.userId) === String(form.assignedTo));
      const payload = {
        ...form,
        dueDate: form.dueDate || undefined,
        requiredSkills: [...new Set(form.requiredSkills.split(",").map((s) => s.trim()).filter(Boolean))],
        assignmentReason: match?.reasons?.join(" · ") || "",
        overrideReason: form.overrideReason.trim(),
      };
      const d = await api.post("/api/tasks", payload);
      toast(d.message);
      setShowAdd(false);
      setForm(EMPTY_TASK);
      setRecommendations([]);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const complete = async (t) => {
    try {
      const d = await api.put(`/api/tasks/${t._id}/status`, { status: "completed" });
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  const openHistory = async (t) => {
    setHistoryTask(t);
    setHistory([]);
    setHistoryLoading(true);
    try {
      const d = await api.get(`/api/tasks/${t._id}/updates`);
      setHistory(d.updates || []);
    } catch (e) { toastError(toast, e); }
    finally { setHistoryLoading(false); }
  };

  const remove = async (id) => {
    if (!confirm("Delete this assignment?")) return;
    try {
      const d = await api.del(`/api/tasks/${id}`);
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  const filtered = filter ? tasks.filter((t) => t.status === filter) : tasks;
  const counts = ["todo", "in-progress", "review", "completed"].map((s) => ({ s, n: tasks.filter((t) => t.status === s).length }));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Work Assignments</div>
          <div className="page-desc">Assign work to your team and track progress</div>
        </div>
        <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> New assignment</button>
      </div>

      <div className="toolbar">
        <button className={`btn ${filter === "" ? "btn-primary" : "btn-outline"}`} onClick={() => setFilter("")}>All ({tasks.length})</button>
        {counts.map(({ s, n }) => (
          <button key={s} className={`btn ${filter === s ? "btn-primary" : "btn-outline"}`} onClick={() => setFilter(s)}>
            {STATUS_LABEL[s]} ({n})
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : filtered.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No assignments yet" hint="Create your first work assignment" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>Task</th><th>Assigned to</th><th>Priority</th><th>Progress</th><th>Due</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t._id}>
                    <td>
                      <b>{t.title}</b>
                      {t.description && <div className="small muted">{t.description}</div>}
                      {t.requiredSkills?.length > 0 && (
                        <div className="small muted">Skills: {t.requiredSkills.join(", ")}</div>
                      )}
                      <div className="small muted">by you • {new Date(t.createdAt).toLocaleDateString()}</div>
                    </td>
                    <td>
                      <div className="flex">
                        <Avatar person={t.assignedTo} size={28} fontSize={10.5} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{t.assignedTo?.name}</div>
                          <div className="small muted">{t.assignedTo?.role}</div>
                          {t.assignmentReason && (
                            <div className="small muted" style={{ maxWidth: 230 }}>{t.assignmentReason}</div>
                          )}
                          {t.overrideReason && (
                            <div className="small" style={{ color: "var(--warning)", maxWidth: 230 }}>
                              Override: {t.overrideReason}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td><span className={`badge ${PRIORITY_BADGE[t.priority]}`}>{t.priority}</span></td>
                    <td style={{ minWidth: 110 }}>
                      <div className="small muted">{taskProgress(t)}%</div>
                      <div style={{ height: 5, borderRadius: 99, background: "var(--bg)", marginTop: 3, overflow: "hidden" }}>
                        <div style={{ width: `${taskProgress(t)}%`, height: "100%", background: t.status === "completed" ? "var(--success)" : "var(--primary)" }} />
                      </div>
                    </td>
                    <td className="small">{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "—"}</td>
                    <td><span className={`badge ${t.status === "completed" ? "badge-success" : t.status === "in-progress" ? "badge-warning" : t.status === "review" ? "badge-info" : "badge-muted"}`}>{STATUS_LABEL[t.status]}</span></td>
                    <td style={{ textAlign: "right" }}>
                      <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                        <button className="btn btn-sm btn-outline" title="Progress history" onClick={() => openHistory(t)}><History size={13} /></button>
                        {t.status === "review" && (
                          <button className="btn btn-sm btn-success" onClick={() => complete(t)}><CheckCircle2 size={13} /> Complete</button>
                        )}
                        <button className="btn btn-sm btn-danger" onClick={() => remove(t._id)}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <Modal title="New work assignment" onClose={() => setShowAdd(false)}>
          <form onSubmit={submit}>
            <div className="field">
              <label className="label">Task title *</label>
              <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Prepare monthly sales report" />
            </div>
            <div className="field">
              <label className="label">Description</label>
              <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Details, expectations, links..." />
            </div>
            <div className="field">
              <label className="label">Required skills</label>
              <input
                className="input"
                value={form.requiredSkills}
                onChange={(e) => {
                  setForm({ ...form, requiredSkills: e.target.value });
                  setRecommendations([]);
                }}
                placeholder="e.g. React, Node.js, MongoDB"
              />
              <div className="flex" style={{ gap: 8, marginTop: 8, alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => fetchRecommendations()}
                  disabled={recLoading}
                >
                  <Sparkles size={13} /> {recLoading ? "Ranking..." : "Recommend assignees"}
                </button>
                <span className="small muted">Ranked by skills, active workload and leave</span>
              </div>
            </div>

            {recommendations.length > 0 && (
              <div className="card" style={{ padding: 12, marginBottom: 14, background: "var(--bg)" }}>
                <div className="flex-between" style={{ marginBottom: 4 }}>
                  <b className="small"><Sparkles size={14} /> Suggested assignees</b>
                  <span className="small muted">skills · workload · availability</span>
                </div>
                {recommendations.slice(0, 3).map((r, index) => (
                  <div
                    key={r.userId}
                    style={{ padding: "9px 0", borderTop: index ? "1px solid var(--border)" : "none" }}
                  >
                    <div className="flex-between" style={{ gap: 8 }}>
                      <div>
                        <b>{r.name}</b>{" "}
                        <span className="small muted">{r.employee.department} · {r.employee.designation}</span>
                      </div>
                      <span className={`badge ${index === 0 ? "badge-success" : "badge-muted"}`}>{r.score}%</span>
                    </div>
                    <div className="small muted" style={{ margin: "3px 0 5px" }}>{r.reasons.join(" · ")}</div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setForm((f) => ({ ...f, assignedTo: String(r.userId) }))}
                    >
                      Use {r.name.split(" ")[0]}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-row">
              <div className="field">
                <label className="label">Assign to *</label>
                <select className="select" required value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}>
                  <option value="">Select person…</option>
                  {people.map((p) => (
                    <option key={p._id} value={p._id}>{p.name} — {p.role}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Priority</label>
                <select className="select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {["low", "medium", "high", "urgent"].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <div className="field">
              <label className="label">Due date</label>
              <input
                className="input"
                type="date"
                value={form.dueDate}
                onChange={(e) => {
                  setForm({ ...form, dueDate: e.target.value });
                  setRecommendations([]);
                }}
              />
            </div>
            {recommendations[0] && form.assignedTo && String(form.assignedTo) !== String(recommendations[0].userId) && (
              <div className="field">
                <label className="label">Override reason *</label>
                <input
                  className="input"
                  required
                  value={form.overrideReason}
                  onChange={(e) => setForm({ ...form, overrideReason: e.target.value })}
                  placeholder="Why choose someone other than the top recommendation?"
                />
              </div>
            )}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Assigning..." : "Assign work"}</button>
          </form>
        </Modal>
      )}

      {historyTask && (
        <Modal title={`Progress history — ${historyTask.title}`} onClose={() => setHistoryTask(null)} size="large">
          {historyLoading ? <Spinner /> : history.length === 0 ? (
            <EmptyState icon={History} title="No updates yet" hint="Status and progress changes will appear here" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>When</th><th>Who</th><th>Change</th><th>Progress</th><th>Note</th></tr></thead>
                <tbody>
                  {history.map((u) => (
                    <tr key={u._id}>
                      <td className="small">{new Date(u.createdAt).toLocaleString()}</td>
                      <td><b>{u.user?.name}</b><div className="small muted">{u.user?.role}</div></td>
                      <td className="small">
                        {u.fromStatus ? `${STATUS_LABEL[u.fromStatus] || u.fromStatus} → ` : ""}
                        {STATUS_LABEL[u.toStatus] || u.toStatus}
                      </td>
                      <td>{u.progress ?? 0}%</td>
                      <td className="small muted">{u.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
