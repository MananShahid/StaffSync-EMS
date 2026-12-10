import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LockKeyhole } from "lucide-react";
import api, { errorText } from "../lib/api.js";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords do not match");
    setBusy(true);
    setError("");
    try {
      await api.post("/api/auth/reset-password", { token, password });
      alert("Password updated! Please log in with your new password.");
      navigate("/login");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!token)
    return (
      <div className="auth-layout">
        <div className="auth-form-side" style={{ gridColumn: "1 / -1" }}>
          <div className="auth-card" style={{ textAlign: "center" }}>
            <h2>Invalid reset link</h2>
            <p className="auth-sub">This link is missing its token. Request a fresh one.</p>
            <Link to="/forgot-password" className="btn btn-primary">Request new link</Link>
          </div>
        </div>
      </div>
    );

  return (
    <div className="auth-layout">
      <div className="auth-form-side" style={{ gridColumn: "1 / -1" }}>
        <div className="auth-card">
          <h2>Choose a new password</h2>
          <p className="auth-sub">Minimum 6 characters. Make it strong.</p>
          {error && <div className="auth-error">{error}</div>}
          <form onSubmit={submit}>
            <div className="field">
              <label className="label">New password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
            </div>
            <div className="field">
              <label className="label">Confirm password</label>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={6} required />
            </div>
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
              <LockKeyhole size={17} /> {busy ? "Updating..." : "Update password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
