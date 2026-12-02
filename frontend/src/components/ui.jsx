import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Keep the page behind a dialog from scrolling while one or more are open.
let openModalCount = 0;
const MODAL_CLOSE_MS = 190;

export const Spinner = ({ size = 24 }) => (
  <div className="spinner" style={{ width: size, height: size }} />
);

export const EmptyState = ({ icon: Icon, title, hint }) => (
  <div className="empty-state">
    <div className="empty-icon">
      {Icon ? <Icon size={30} /> : <span aria-hidden="true">📭</span>}
    </div>
    <h3>{title}</h3>
    {hint && <p className="empty-hint">{hint}</p>}
  </div>
);

const STATUS_BADGE = {
  present: "badge-success",
  late: "badge-warning",
  absent: "badge-danger",
  leave: "badge-info",
  pending: "badge-warning",
  approved: "badge-success",
  rejected: "badge-danger",
  cancelled: "badge-muted",
  todo: "badge-muted",
  "in-progress": "badge-info",
  review: "badge-primary",
  completed: "badge-success",
  active: "badge-success",
  inactive: "badge-muted",
  resigned: "badge-danger",
  low: "badge-info",
  medium: "badge-warning",
  high: "badge-danger",
  urgent: "badge-danger",
};

export const StatusBadge = ({ status }) => {
  const cls = STATUS_BADGE[status] || "badge-muted";
  return <span className={`badge ${cls}`}>{String(status || "").replace(/-/g, " ")}</span>;
};

const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Staff pictures live on the employee record, administrator pictures on the
// account itself. Fall back to initials when there is no picture, and again if
// a stored file no longer loads.
export const Avatar = ({ person, photo, size = 34, fontSize = 12.5, square = false, className = "", alt }) => {
  const [broken, setBroken] = useState(false);
  const url =
    photo || person?.profilePhoto?.url || person?.employee?.profilePhoto?.url || person?.avatarUrl || "";
  const name = person?.fullName || person?.name || "";
  const classes = `avatar${square ? " avatar-sq" : ""}${className ? ` ${className}` : ""}`;

  if (url && !broken) {
    return (
      <img
        className={`${classes} avatar-img`}
        style={{ width: size, height: size }}
        src={url}
        alt={alt || `${name} profile`}
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className={classes} style={{ width: size, height: size, fontSize }}>
      {initialsOf(name)}
    </span>
  );
};

// Requests move through two stages: the reporting manager acknowledges first,
// then HR or an administrator gives the final decision. This badge shows stage 1
// so a manager approval is never mistaken for the final one.
export const ManagerStageBadge = ({ managerApproval }) => {
  const status = managerApproval?.status;
  const style = { textTransform: "none", whiteSpace: "nowrap" };
  if (status === "approved")
    return <span className="badge badge-success" style={style}>Manager approved</span>;
  if (status === "rejected")
    return <span className="badge badge-danger" style={style}>Manager rejected</span>;
  if (status === "not_required")
    return <span className="badge badge-muted" style={style}>No manager</span>;
  return <span className="badge badge-warning" style={style}>Awaiting manager</span>;
};

// Decided leave requests read better with the approver attached, e.g.
// "Approved by Fatima Khan". Older demo rows have no approver recorded, so
// fall back to the role the request was routed to. A pending request that the
// manager has acknowledged says so explicitly.
export const LeaveStatusBadge = ({ status, approver, route, managerApproval }) => {
  if (status === "pending" && managerApproval?.status === "approved")
    return (
      <span className="badge badge-warning" style={{ textTransform: "none", whiteSpace: "nowrap" }}>
        Manager approved · awaiting HR/Admin
      </span>
    );
  if (!["approved", "rejected"].includes(status)) return <StatusBadge status={status} />;
  const routedRole = route === "admin" ? "Admin" : route === "manager" ? "Manager" : "HR";
  const decidedBy =
    approver?.name ||
    (managerApproval?.status === "rejected" ? managerApproval?.decidedBy?.name : "") ||
    (status === "approved" ? "HR/Admin" : routedRole);
  return (
    <span
      className={`badge ${status === "approved" ? "badge-success" : "badge-danger"}`}
      style={{ textTransform: "none", whiteSpace: "nowrap" }}
    >
      {status === "approved" ? "Approved" : "Rejected"} by {decidedBy}
    </span>
  );
};

export const StatCard = ({ icon: Icon, color, value, label }) => (
  <div className="stat">
    {Icon && (
      <div className="stat-top" style={{ color: color || "var(--primary)" }}>
        <Icon size={19} />
      </div>
    )}
    <div className="stat-num">{value}</div>
    <div className="stat-label">{label}</div>
  </div>
);

export const Modal = ({ title, onClose, children, size = "medium" }) => {
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);

  useEffect(() => {
    openModalCount += 1;
    document.body.classList.add("modal-open");
    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (!openModalCount) document.body.classList.remove("modal-open");
    };
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const requestClose = () => {
    if (closing) return;
    setClosing(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    closeTimer.current = setTimeout(onClose, reduced ? 0 : MODAL_CLOSE_MS);
  };

  // A body-level portal keeps the dialog above the workspace and outside any
  // animated/transformed page container, so it stays fixed while scrolling.
  return createPortal(
    <div className={`modal-overlay ${closing ? "is-closing" : ""}`} onClick={requestClose}>
      <div className={`modal modal-${size}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={requestClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
};