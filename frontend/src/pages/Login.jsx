import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail, Lock, Eye, EyeOff, AlertCircle, ArrowRight, Sun, Moon, Zap, Check,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { errorText } from "../lib/api.js";
import { useData } from "../context/DataContext.jsx";
import { useTheme } from "../hooks/useTheme.js";
import BrandLogo from "../components/BrandLogo.jsx";

const DEMO_ACCOUNTS = [
  {
    label: "Admin",
    email: "admin@ems.com",
    password: "Admin@123",
    scope: "Full control — user accounts, payroll, working hours and the audit trail.",
  },
  {
    label: "HR",
    email: "hr@ems.com",
    password: "Hr@123456",
    scope: "People operations — leave approvals, payroll and the email inbox.",
  },
  {
    label: "Manager",
    email: "manager@ems.com",
    password: "Manager@123",
    scope: "Team lead — team attendance, WFH approvals and work assignments.",
  },
  {
    label: "Employee",
    email: "ali@ems.com",
    password: "Employee@123",
    scope: "Self-service — clock in, request leave, chat and download payslips.",
  },
];

export default function Login() {
  const { login } = useAuth();
  const { toast } = useData();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const heroRef = useRef(null);
  const frameRef = useRef(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await login(email, password);
      toast(`Welcome back, ${data.user.name}!`);
      navigate("/app");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const quickFill = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError("");
    setPicked(acc.email);
  };

  // Spotlight follows the pointer across the background. One style write per
  // frame, not one per mousemove event.
  const onHeroMove = (e) => {
    const el = heroRef.current;
    if (!el) return;
    const { clientX, clientY } = e;
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${((clientX - rect.left) / rect.width) * 100}%`);
      el.style.setProperty("--my", `${((clientY - rect.top) / rect.height) * 100}%`);
    });
  };

  const pickedAccount = DEMO_ACCOUNTS.find((acc) => acc.email === picked);

  return (
    <div
      className="auth-center-page"
      ref={heroRef}
      onPointerMove={onHeroMove}
      onPointerLeave={() => {
        const el = heroRef.current;
        if (!el) return;
        el.style.setProperty("--mx", "50%");
        el.style.setProperty("--my", "24%");
      }}
    >
      <button
        type="button"
        className="auth-theme-toggle"
        onClick={toggle}
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      >
        {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      <div className="auth-center-stack">
        <div className="auth-center-brand">
          <BrandLogo size={44} />
          <div>
            <div className="auth-brand-name">StaffSync</div>
            <div className="auth-brand-sub">Employee management suite</div>
          </div>
          <span className="auth-live-chip">
            <span className="auth-live-dot" /> Live
          </span>
        </div>

        <p className="auth-center-tagline">Welcome back — sign in to your StaffSync workspace.</p>

        {/* Only the sign-in details live in the centred card. Everything else
            sits on the aurora behind it. */}
        <div className="auth-card auth-card-minimal">
          <form onSubmit={submit} aria-label="Sign in">
            {error && (
              <div className="auth-error auth-error-rich" role="alert" key={error}>
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="auth-field">
              <label className="auth-field-label" htmlFor="login-email">Email address</label>
              <div className="auth-input">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setPicked(""); }}
                  placeholder="you@company.com"
                  autoComplete="email"
                  required
                />
                {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && <Check size={14} className="auth-input-check" />}
              </div>
            </div>

            <div className="auth-field">
              <div className="auth-field-row">
                <label className="auth-field-label" htmlFor="login-password">Password</label>
                <Link to="/forgot-password" className="auth-mini-link">Forgot?</Link>
              </div>
              <div className="auth-input">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setPicked(""); }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="auth-reveal"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button className="btn btn-primary btn-lg btn-block auth-submit" disabled={busy} aria-busy={busy}>
              {busy ? (
                <><span className="spinner auth-spinner" /> Signing in…</>
              ) : (
                <>Sign in <ArrowRight size={17} /></>
              )}
            </button>
          </form>
        </div>

        {/* Background layer: demo access, kept outside the card so the centre
            stays a clean sign-in form. */}
        <div className="auth-bg-demos">
          <div className="auth-bg-demos-head">
            <Zap size={12} /> Demo accounts <span>click to fill</span>
          </div>
          <div className="auth-bg-chips">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className={`auth-bg-chip${picked === acc.email ? " active" : ""}`}
                onClick={() => quickFill(acc)}
                aria-pressed={picked === acc.email}
              >
                {acc.label}
              </button>
            ))}
          </div>
          <p className="auth-bg-note">
            {pickedAccount
              ? `${pickedAccount.email} · ${pickedAccount.password} — ${pickedAccount.scope}`
              : "Pick a role to fill the form instantly."}
          </p>
        </div>

        <Link to="/" className="auth-bg-back">← Back to home</Link>
      </div>
    </div>
  );
}
