import { useState } from "react";
import { AlertCircle, LockKeyhole } from "lucide-react";
import api, { errorText } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";

// Shown instead of the workspace when a sign-in used an admin-issued temporary
// password. The API refuses every other route for such a session, so this screen
// is the only way forward.
export default function ForcePasswordChange() {
  const { user, setUser, logout } = useAuth();
  const { toast } = useData();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setError("New passwords do not match");
    if (form.newPassword.length < 6) return setError("New password must be at least 6 characters");
    setBusy(true);
    setError("");
    try {
      const d = await api.post("/api/auth/change-password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      // The server only lifts the gate by clearing this flag, so mirror it here
      // rather than spending a second round trip on /auth/me.
      setUser((u) => (u ? { ...u, mustChangePassword: false } : u));
      toast(d.message);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-form-side" style={{ gridColumn: "1 / -1" }}>
        <div className="auth-card">
          <h2>Set a new password</h2>
          <p className="auth-sub">
            {user?.name ? `${user.name}, your account` : "Your account"} was set up with a
            temporary password. Choose your own to continue — the rest of the workspace stays
            locked until you do.
          </p>

          {error && (
            <div className="auth-error auth-error-rich" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={submit}>
            <div className="field">
              <label className="label" htmlFor="temp-current">
                Current (temporary) password
              </label>
              <input
                id="temp-current"
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="temp-new">
                New password
              </label>
              <input
                id="temp-new"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="temp-confirm">
                Confirm new password
              </label>
              <input
                id="temp-confirm"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              />
            </div>
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
              <LockKeyhole size={17} /> {busy ? "Saving..." : "Set password and continue"}
            </button>
          </form>

          <button type="button" className="btn btn-ghost btn-block mt-2" onClick={logout}>
            Sign out instead
          </button>
        </div>
      </div>
    </div>
  );
}
