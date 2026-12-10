import { useEffect, useState } from "react";
import { Mail, Lock } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { Spinner, EmptyState, StatusBadge, Modal } from "../components/ui.jsx";

export default function EmailOutbox() {
  const { toast } = useData();
  const { user } = useAuth();
  // Email bodies contain password-reset links and temporary passwords, so the
  // API only serves them to the super admin. A regular admin who bookmarks the
  // URL sees this instead of an error toast.
  const allowed = user?.role === "admin" && !!user?.isSuperAdmin;
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return undefined;
    }
    let alive = true;
    api.get("/api/admin/emails")
      .then((d) => { if (alive) setEmails(d.emails); })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [allowed]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Email Inbox</div>
          <div className="page-desc">Every email the system sent or received — captured in-app when SMTP isn't configured</div>
        </div>
        <button className="btn btn-outline" onClick={() => window.location.reload()}>Refresh</button>
      </div>

      {!allowed ? (
        <EmptyState
          icon={Lock}
          title="Super admin only"
          hint="Outbox messages can contain password-reset links and temporary passwords, so only the super admin can read them."
        />
      ) : loading ? <Spinner /> : emails.length === 0 ? (
        <EmptyState icon={Mail} title="No emails yet" hint="Welcome emails, leave decisions and pay slips will appear here" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>To</th><th>Subject</th><th>Status</th><th>When</th><th></th></tr></thead>
              <tbody>
                {emails.map((e) => (
                  <tr key={e._id}>
                    <td className="small">{e.to}</td>
                    <td><b>{e.subject}</b></td>
                    <td><StatusBadge status={e.status} /></td>
                    <td className="small muted">{new Date(e.createdAt).toLocaleString()}</td>
                    <td><button className="btn btn-sm btn-outline" onClick={() => setViewing(e)}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewing && (
        <Modal title={viewing.subject} onClose={() => setViewing(null)} wide>
          <p className="small muted mb-2">To: {viewing.to} • {viewing.status} via {viewing.provider}</p>
          <div
            style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 18, background: "var(--surface-2)" }}
            dangerouslySetInnerHTML={{ __html: viewing.body }}
          />
        </Modal>
      )}
    </div>
  );
}
