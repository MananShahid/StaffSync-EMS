import { useEffect, useState } from "react";
import { Copy, KeyRound, ShieldCheck } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, StatusBadge, Modal } from "../components/ui.jsx";

export default function UserAccounts() {
  const { toast, employeeRevision } = useData();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState("");
  const [resetDone, setResetDone] = useState(null);

  const load = () => api.get("/api/admin/users").then((d) => setUsers(d.users)).catch((e) => toastError(toast, e)).finally(() => setLoading(false));
  useEffect(() => { load(); }, [employeeRevision]);

  const toggle = async (u) => {
    try {
      const d = await api.put(`/api/admin/users/${u._id}/toggle`);
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  const remove = async (u) => {
    const ok = window.confirm(
      `Delete the account for ${u.name} (${u.email})?\n\nThis permanently deletes the account, the employee record and their attendance, leave and payroll history. This cannot be undone.`
    );
    if (!ok) return;
    try {
      const d = await api.del(`/api/admin/users/${u._id}`);
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  // Generates a fresh temporary password on the server and shows it once here.
  const resetPassword = async (u) => {
    const ok = window.confirm(
      `Reset the password for ${u.name} (${u.email})?\n\nA new temporary password is generated, their current password stops working, and they are signed out everywhere immediately.`
    );
    if (!ok) return;
    setResetting(u._id);
    try {
      const d = await api.put(`/api/admin/users/${u._id}/password`);
      toast(d.message);
      setResetDone({ name: u.name, email: u.email, tempPassword: d.tempPassword });
    } catch (e) {
      toastError(toast, e);
    } finally {
      setResetting("");
    }
  };

  const copyReset = async () => {
    if (!resetDone?.tempPassword) return;
    try {
      await navigator.clipboard.writeText(
        `Email: ${resetDone.email}\nTemporary password: ${resetDone.tempPassword}`
      );
      toast("Credentials copied");
    } catch {
      toast("Copy the password from the box", "error");
    }
  };

  const changeRole = async (u, role) => {
    try {
      const d = await api.put(`/api/admin/users/${u._id}/role`, { role });
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">User Accounts</div>
          <div className="page-desc">Manage staff roles and account access. Administrator accounts are managed separately.</div>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id}>
                    <td><b>{u.name}</b><div className="small muted">{u.email}{u.employee ? ` • ${u.employee.employeeCode}` : ""}</div></td>
                    <td>
                      {u.role === "admin" ? (
                        <span className="flex" style={{ gap: 6 }} title="The admin role is fixed and cannot be changed">
                          <span className="badge badge-primary">admin</span>
                          <ShieldCheck size={13} className="muted" />
                        </span>
                      ) : (
                        <select className="select" style={{ padding: "6px 10px", fontSize: 12.5, width: 130 }} value={u.role} onChange={(e) => changeRole(u, e.target.value)}>
                          {["employee", "manager", "hr"].map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      )}
                    </td>
                    <td><StatusBadge status={u.isActive ? "active" : "inactive"} /></td>
                    <td className="small muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "never"}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div className="flex" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <button
                          className="btn btn-sm btn-outline"
                          title={`Reset ${u.name}'s password to a new temporary password`}
                          disabled={resetting === u._id}
                          onClick={() => resetPassword(u)}
                        >
                          <KeyRound size={13} /> {resetting === u._id ? "Resetting..." : "Reset password"}
                        </button>
                        <button className={`btn btn-sm ${u.isActive ? "btn-danger" : "btn-success"}`} onClick={() => toggle(u)}>
                          {u.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          className="btn btn-sm btn-outline"
                          style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
                          title={`Delete ${u.name}'s account`}
                          onClick={() => remove(u)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {resetDone && (
        <Modal title="Temporary password" onClose={() => setResetDone(null)}>
          <p className="small muted" style={{ marginTop: 0 }}>
            Share these credentials with <b>{resetDone.name}</b> ({resetDone.email}). The reset
            email is in the Email Inbox when SMTP is not configured.
          </p>
          <div className="field">
            <label className="label">Temporary password</label>
            <div className="flex" style={{ gap: 8 }}>
              <input className="input" readOnly value={resetDone.tempPassword || ""} />
              <button type="button" className="btn btn-outline" onClick={copyReset}>
                <Copy size={14} /> Copy
              </button>
            </div>
            <span className="small muted">
              Shown only once. They must set their own password at first sign-in.
            </span>
          </div>
          <div className="flex" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-primary" onClick={() => setResetDone(null)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
