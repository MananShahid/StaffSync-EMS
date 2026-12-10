import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowRightLeft, Copy, Crown, Info, Mail, ShieldCheck, UserPlus,
} from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Avatar, EmptyState, Modal, Spinner, StatusBadge } from "../components/ui.jsx";

const fmtDateTime = (v) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Never signed in";

// Administrator accounts live on User, never Employee. This page is visible only
// to the single super admin, who can add admins and hand over super-admin access.
export default function Administrators() {
  const { user, setUser } = useAuth();
  const { toast } = useData();
  const navigate = useNavigate();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", email: "" });
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [created, setCreated] = useState(null);

  const load = async () => {
    try {
      const d = await api.get("/api/admin/admins");
      setAdmins(d.admins || []);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.isSuperAdmin) load();
    else setLoading(false);
  }, [user?.isSuperAdmin]);

  if (!user?.isSuperAdmin) return <Navigate to="/app" replace />;

  const myId = user.id || user._id;

  const submitAdmin = async (e) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const d = await api.post("/api/admin/admins", {
        name: form.name.trim(),
        email: form.email.trim(),
      });
      setCreated(d);
      setForm({ name: "", email: "" });
      setShowAdd(false);
      await load();
      toast(d.message);
    } catch (err) {
      toastError(toast, err);
    } finally {
      setCreating(false);
    }
  };

  const copyPassword = async () => {
    if (!created?.tempPassword) return;
    try {
      await navigator.clipboard.writeText(created.tempPassword);
      toast("Temporary password copied");
    } catch {
      toast("Copy the password from the box below", "error");
    }
  };

  const toggleActive = async (admin) => {
    if (!window.confirm(`${admin.isActive ? "Deactivate" : "Activate"} ${admin.name}?`)) return;
    setBusyId(admin._id);
    try {
      const d = await api.put(`/api/admin/users/${admin._id}/toggle`);
      toast(d.message);
      await load();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusyId("");
    }
  };

  const transfer = async (admin) => {
    const ok = window.confirm(
      `Transfer super-admin authority to ${admin.name}?\n\nYou will become a regular administrator and will no longer be able to view or manage administrator accounts.`
    );
    if (!ok) return;
    setBusyId(admin._id);
    try {
      const d = await api.put(`/api/admin/admins/${admin._id}/super`);
      toast(d.message);
      setUser((u) => (u ? { ...u, isSuperAdmin: false } : u));
      navigate("/app");
    } catch (e) {
      toastError(toast, e);
      setBusyId("");
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Administrators</div>
          <div className="page-desc">Super-admin access, separate from employee accounts</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <UserPlus size={15} /> Add administrator
        </button>
      </div>

      <div
        className="small muted mb-2"
        style={{
          borderLeft: "3px solid var(--primary)",
          background: "var(--primary-soft)",
          borderRadius: 8,
          padding: "10px 12px",
          lineHeight: 1.55,
          display: "flex",
          gap: 8,
        }}
      >
        <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          Administrators are a separate role, not employees. Adding or deactivating an admin
          never changes the employee count, payroll, attendance or leave balances.
        </span>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <div className="spinner-wrap"><Spinner /></div>
        ) : admins.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No administrators yet"
            hint="Add an administrator to give someone executive access."
          />
        ) : (
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Authority</th>
                  <th>Status</th>
                  <th>Last sign-in</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {admins.map((admin) => {
                  const isMe = String(admin._id) === String(myId);
                  return (
                    <tr key={admin._id}>
                      <td>
                        <div className="flex" style={{ gap: 10, alignItems: "center" }}>
                          <Avatar person={admin} size={28} fontSize={11} className="avatar-sm" />
                          <div>
                            <b>{admin.name}{isMe ? " (you)" : ""}</b>
                            <div className="small muted flex" style={{ gap: 5, alignItems: "center" }}>
                              <Mail size={11} /> {admin.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {admin.isSuperAdmin ? (
                          <span className="badge badge-primary flex" style={{ gap: 5, width: "fit-content" }}>
                            <Crown size={12} /> Super admin
                          </span>
                        ) : (
                          <span className="badge badge-muted">Admin</span>
                        )}
                      </td>
                      <td><StatusBadge status={admin.isActive === false ? "inactive" : "active"} /></td>
                      <td className="small muted">{fmtDateTime(admin.lastLoginAt)}</td>
                      <td style={{ textAlign: "right" }}>
                        {admin.isSuperAdmin ? (
                          <span className="small muted">Protected account</span>
                        ) : (
                          <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                            <button
                              className="btn btn-outline btn-sm"
                              disabled={busyId === admin._id}
                              onClick={() => transfer(admin)}
                              title="Make this administrator the super admin"
                            >
                              <ArrowRightLeft size={13} /> Transfer
                            </button>
                            <button
                              className={`btn btn-sm ${admin.isActive === false ? "btn-success" : "btn-danger"}`}
                              disabled={busyId === admin._id}
                              onClick={() => toggleActive(admin)}
                            >
                              {busyId === admin._id
                                ? "Working..."
                                : admin.isActive === false ? "Activate" : "Deactivate"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <Modal title="Add administrator" onClose={() => setShowAdd(false)}>
          <form onSubmit={submitAdmin}>
            <div className="field">
              <label className="label">Full name *</label>
              <input
                className="input"
                required
                maxLength={80}
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ayesha Khan"
              />
            </div>
            <div className="field">
              <label className="label">Work email *</label>
              <input
                className="input"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@company.com"
              />
              <span className="small muted">
                A temporary password is generated and sent to the email inbox. This account will
                not create an employee record.
              </span>
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={creating || !form.name.trim() || !form.email.trim()}
              >
                {creating ? "Creating..." : "Create administrator"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {created && (
        <Modal title="Administrator created" onClose={() => setCreated(null)}>
          <p className="small muted" style={{ marginTop: 0 }}>
            Share these credentials with <b>{created.admin?.name}</b> ({created.admin?.email}).
            The welcome email is in the Email Inbox.
          </p>
          <div className="field">
            <label className="label">Temporary password</label>
            <div className="flex" style={{ gap: 8 }}>
              <input className="input" readOnly value={created.tempPassword || ""} />
              <button type="button" className="btn btn-outline" onClick={copyPassword}>
                <Copy size={14} /> Copy
              </button>
            </div>
            <span className="small muted">
              This password is shown only once. They will set their own password before the workspace opens.
            </span>
          </div>
          <div className="flex" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-primary" onClick={() => setCreated(null)}>Done</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
