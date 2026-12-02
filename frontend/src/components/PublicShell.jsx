import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import BrandLogo from "./BrandLogo.jsx";

/* ─────────────────────────────────────────────────────────────
   Public site shell — shared by Landing / About / Contact.
   Top nav (brand · About · Contact · Sign in) + footer.
   `cta` lets pages place a primary action in the nav area.
   ───────────────────────────────────────────────────────────── */
export default function PublicShell({ cta, children, className = "" }) {
  const { user } = useAuth();
  const workspaceHref = "/app";
  const signIn = user
    ? { to: workspaceHref, label: "Open workspace" }
    : { to: "/login", label: "Sign in" };

  return (
    <div className={`pub-shell ${className}`.trim()}>
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <Link to="/" className="pub-brand">
            <BrandLogo size={34} />
            <span className="pub-brand-name">StaffSync</span>
          </Link>

          <nav className="pub-links" aria-label="Site">
            <NavLink to="/about" className={({ isActive }) => (isActive ? "active" : "")}>About us</NavLink>
            <NavLink to="/contact" className={({ isActive }) => (isActive ? "active" : "")}>Contact</NavLink>
          </nav>

          <div className="pub-nav-actions">
            {cta}
            <Link to={signIn.to} className="btn btn-primary btn-sm">{signIn.label}</Link>
          </div>
        </div>
      </header>

      <main className="pub-main">{children}</main>

      <footer className="pub-footer">
        <div className="pub-footer-inner">
          <div className="pub-brand pub-brand-footer">
            <BrandLogo size={30} />
            <span>StaffSync — one workspace for people, time and pay.</span>
          </div>
          <nav className="pub-links" aria-label="Footer">
            <Link to="/about">About us</Link>
            <Link to="/contact">Contact</Link>
            <Link to={signIn.to}>{signIn.label}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
