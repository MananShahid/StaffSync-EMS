import { useEffect, useState } from "react";
import { ClipboardList, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";
import { PRIORITY_BADGE, STATUS_LABEL, taskProgress } from "./Tasks.jsx";

const NEXT_STATUS = { todo: "in-progress", "in-progress": "review" };

function TaskCard({ task, onChanged }) {
  const { toast } = useData();
  const [progress, setProgress] = useState(task.progress || 0);
  const [busy, setBusy] = useState(false);

  const save = async (payload, message) => {
    setBusy(true);
    try {
      const d = await api.put(`/api/tasks/${task._id}/status`, payload);
      toast(message || d.message);
      onChanged();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusy(false);
    }
  };

  const next = NEXT_STATUS[task.status];
  const percent = taskProgress(task);

  return (
    <div className="card" style={{ borderLeft: `4px solid ${task.status === "completed" ? "var(--success)" : task.priority === "urgent" ? "var(--danger)" : task.priority === "high" ? "var(--warning)" : "var(--primary)"}` }}>
      <div className="flex-between" style={{ flexWrap: "wrap", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="flex" style={{ flexWrap: "wrap", gap: 8 }}>
            <b style={{ fontSize: 15 }}>{task.title}</b>
            <span className={`badge ${PRIORITY_BADGE[task.priority]}`}>{task.priority}</span>
            <span className={`badge ${task.status === "completed" ? "badge-success" : task.status === "in-progress" ? "badge-warning" : task.status === "review" ? "badge-info" : "badge-muted"}`}>
              {STATUS_LABEL[task.status]}
            </span>
          </div>
          {task.description && <div className="muted mt-1" style={{ fontSize: 13.5 }}>{task.description}</div>}
          <div className="small muted mt-1">
            Assigned by {task.assignedBy?.name} • {new Date(task.createdAt).toLocaleDateString()}
            {task.dueDate && <> • due <b>{new Date(task.dueDate).toLocaleDateString()}</b></>}
            {task.completedAt && <> • ✅ completed {new Date(task.completedAt).toLocaleDateString()}</>}
          </div>

          <div className="mt-2" style={{ maxWidth: 340 }}>
            <div className="flex-between small muted">
              <span>Progress</span><b>{percent}%</b>
            </div>
            <div style={{ height: 6, borderRadius: 99, background: "var(--bg)", marginTop: 4, overflow: "hidden" }}>
              <div style={{ width: `${percent}%`, height: "100%", background: task.status === "completed" ? "var(--success)" : "var(--primary)" }} />
            </div>
            {task.status !== "completed" && task.status !== "review" && (
              <div className="flex mt-1" style={{ gap: 8 }}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  style={{ flex: 1 }}
                  aria-label="Progress percentage"
                />
                <button
                  className="btn btn-sm btn-outline"
                  disabled={busy || progress === percent}
                  onClick={() => save({ progress }, "Progress updated")}
                >
                  Save
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex" style={{ gap: 8, alignItems: "center" }}>
          {task.status === "review" ? (
            <span className="badge badge-info"><Clock size={12} /> Waiting for review</span>
          ) : task.status === "completed" ? (
            <span className="badge badge-success"><CheckCircle2 size={12} /> Signed off</span>
          ) : (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => save({ status: next, progress: next === "review" ? Math.max(progress, percent) : progress })}
            >
              <ArrowRight size={15} /> {next === "review" ? "Submit for review" : `Move to ${STATUS_LABEL[next]}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MyTasks() {
  const { toast } = useData();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () =>
    api.get("/api/tasks/mine")
      .then((d) => setTasks(d.tasks))
      .catch((e) => toastError(toast, e))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const pending = tasks.filter((t) => t.status !== "completed").length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">My Tasks</div>
          <div className="page-desc">{pending} open assignment{pending === 1 ? "" : "s"} out of {tasks.length} — update progress and submit completed work for review</div>
        </div>
      </div>

      {loading ? <Spinner /> : tasks.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No assignments yet" hint="Work assigned to you by HR, managers or admins appears here" />
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {tasks.map((t) => <TaskCard key={t._id} task={t} onChanged={load} />)}
        </div>
      )}
    </div>
  );
}
