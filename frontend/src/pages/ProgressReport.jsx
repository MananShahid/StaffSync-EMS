import { useEffect, useState } from "react";
import { TrendingUp, RefreshCw, Sparkles, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";

const isApprover = (user) => ["admin", "hr", "manager"].includes(user?.role);

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

const periodLabel = (period) => {
  if (!period) return "";
  const [y, m] = period.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString([], { month: "long", year: "numeric" });
};

const Metric = ({ label, value }) => (
  <div className="progress-metric">
    <div className="progress-metric-num">{value}</div>
    <div className="progress-metric-label">{label}</div>
  </div>
);

export default function ProgressReport() {
  const { user } = useAuth();
  const { toast } = useData();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async (isAlive) => {
    try {
      const data = await api.get("/api/progress/mine");
      if (isAlive && !isAlive()) return;
      setReports(data.reports || []);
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

  const generate = async () => {
    setBusy(true);
    try {
      const d = await api.post("/api/progress/generate", {});
      toast(d.report?.source === "gemini" ? "Report generated with AI" : "Report generated");
      await load();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">Progress Reports</div>
          <div className="page-desc">
            {isApprover(user)
              ? "Generate a summary of your own month from live attendance, leave, payroll and assignment data."
              : "Your monthly summary, built from your own attendance, leave, payroll and assignment data."}
          </div>
        </div>
        <button className="btn btn-primary" onClick={generate} disabled={busy}>
          {busy ? <Spinner size={14} /> : <RefreshCw size={15} />}
          {busy ? "Generating..." : "Generate this month"}
        </button>
      </div>

      {reports.length === 0 && (
        <EmptyState
          icon={TrendingUp}
          title="No progress reports yet"
          hint="Hit “Generate this month” to build one from your live EMS data."
        />
      )}

      {reports.map((r) => {
        const m = r.metrics || {};
        return (
          <article key={r._id} className="card progress-card mt-2">
            <header className="progress-card-head">
              <div>
                <h3>{periodLabel(r.period)}</h3>
                <span className="progress-card-date">
                  <Clock size={13} /> Generated {fmtDate(r.createdAt)}
                </span>
              </div>
              <span className={`badge ${r.source === "gemini" ? "badge-primary" : "badge-muted"}`}>
                {r.source === "gemini" ? <Sparkles size={12} /> : null}
                {r.source === "gemini" ? "AI summary" : "Rule based"}
              </span>
            </header>

            <p className="progress-summary">{r.summary}</p>

            <div className="progress-metrics">
              <Metric label="Present days" value={m.presentDays ?? 0} />
              <Metric label="Late arrivals" value={m.lateDays ?? 0} />
              <Metric label="Leave days" value={m.leaveDays ?? 0} />
              <Metric label="Overtime (h)" value={m.overtimeHours ?? 0} />
              <Metric label="Tasks done" value={m.tasksCompleted ?? 0} />
              <Metric label="Tasks open" value={m.tasksOpen ?? 0} />
            </div>

            {(r.highlights?.length > 0 || r.concerns?.length > 0) && (
              <div className="progress-notes">
                {r.highlights?.length > 0 && (
                  <div className="progress-note-block">
                    <div className="progress-note-title ok">
                      <CheckCircle2 size={14} /> Highlights
                    </div>
                    <ul>
                      {r.highlights.map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                  </div>
                )}
                {r.concerns?.length > 0 && (
                  <div className="progress-note-block">
                    <div className="progress-note-title warn">
                      <AlertTriangle size={14} /> Needs attention
                    </div>
                    <ul>
                      {r.concerns.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
