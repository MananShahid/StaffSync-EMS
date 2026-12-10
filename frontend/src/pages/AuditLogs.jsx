import { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";

export default function AuditLogs() {
  const { toast } = useData();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.get(`/api/admin/audit-logs?page=${page}&limit=40`)
      .then((d) => { if (alive) setLogs(d.logs); })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [page]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Audit Logs</div>
          <div className="page-desc">Complete system activity trail — page {page}</div>
        </div>
        <div className="flex">
          <button className="btn btn-outline btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>← Newer</button>
          <button className="btn btn-outline btn-sm" disabled={logs.length < 40} onClick={() => setPage(page + 1)}>Older →</button>
        </div>
      </div>

      {loading ? <Spinner /> : logs.length === 0 ? (
        <EmptyState icon={ScrollText} title="No audit entries" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th><th>IP</th></tr></thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="small muted" style={{ whiteSpace: "nowrap" }}>{new Date(log.createdAt).toLocaleString()}</td>
                    <td><b>{log.actorName || "system"}</b></td>
                    <td><span className="badge badge-primary">{log.action}</span></td>
                    <td>{log.target || "—"}</td>
                    <td className="small muted">{log.details || "—"}</td>
                    <td className="small muted">{log.ip || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
