import { useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound, MailCheck } from "lucide-react";
import api, { errorText } from "../lib/api.js";
import BrandLogo from "../components/BrandLogo.jsx";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/api/auth/forgot-password", { email });
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-hero">
        <div className="auth-hero-brand">
          <BrandLogo size={44} />
          <div className="brand-name" style={{ color: "#fff" }}>StaffSync</div>
        </div>
        <div>
          <h1>Locked out?<br />We've <em>got you</em>.</h1>
          <p>Enter your work email and we'll send you a secure link to reset your password. Links expire after 15 minutes.</p>
        </div>
        <div></div>
      </div>

      <div className="auth-form-side">
        <div className="auth-card">
          {sent ? (
            <>
              <MailCheck size={40} color="var(--success)" />
              <h2 className="mt-2">Check your inbox</h2>
              <p className="auth-sub">
                If an account exists for <b>{email}</b>, a reset link is on its way. (No SMTP configured? The email
                appears in the in-app <b>Email Inbox</b> — admins can view it there.)
              </p>
              <Link to="/login" className="btn btn-primary btn-block">Back to login</Link>
            </>
          ) : (
            <>
              <h2>Reset password</h2>
              <p className="auth-sub">We'll email you a secure reset link</p>
              {error && <div className="auth-error">{error}</div>}
              <form onSubmit={submit}>
                <div className="field">
                  <label className="label">Email address</label>
                  <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
                </div>
                <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                  <KeyRound size={17} /> {busy ? "Sending..." : "Send reset link"}
                </button>
              </form>
              <p className="mt-2" style={{ textAlign: "center", fontSize: 13 }}>
                <Link to="/login">Back to login</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
