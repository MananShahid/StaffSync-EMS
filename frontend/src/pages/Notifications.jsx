import { Bell, CheckCheck } from "lucide-react";
import { useData } from "../context/DataContext.jsx";
import { EmptyState } from "../components/ui.jsx";
import { useNavigate } from "react-router-dom";

// Notification links are stored as workspace paths. Older records point at
// pre-"/app" routes (the seeded welcome one is "/"), which now resolve to the
// public marketing site and look like a sign-out — so always bring the target
// back inside the workspace.
const appPath = (link) => {
  if (!link) return null;
  if (link === "/app" || link.startsWith("/app/")) return link;
  return `/app${link.startsWith("/") ? link : `/${link}`}`;
};

export default function Notifications() {
  const { notifications, unread, markRead, markAllRead } = useData();
  const navigate = useNavigate();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Notifications</div>
          <div className="page-desc">{unread} unread</div>
        </div>
        {unread > 0 && (
          <button className="btn btn-outline" onClick={markAllRead}><CheckCheck size={15} /> Mark all read</button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" hint="Leave updates, pay slips and announcements appear here" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          {notifications.map((n) => (
            <div
              key={n._id}
              className={`notif-item ${!n.isRead ? "unread" : ""}`}
              onClick={() => { if (!n.isRead) markRead(n._id); const target = appPath(n.link); if (target) navigate(target); }}
              style={{ padding: "16px 20px" }}
            >
              {!n.isRead && <span className="notif-dot" />}
              <div style={{ flex: 1 }}>
                <div className="flex-between">
                  <b style={{ fontSize: 13.5 }}>{n.title}</b>
                  <span className="small muted">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <div className="muted" style={{ fontSize: 13 }}>{n.body}</div>
              </div>
              <span className={`badge ${n.type === "payroll" ? "badge-success" : n.type === "leave" ? "badge-primary" : "badge-muted"}`}>{n.type}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
