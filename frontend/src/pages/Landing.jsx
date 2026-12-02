import { Link } from "react-router-dom";
import {
  Users, CalendarCheck, Banknote, ClipboardList, MessageSquare, TrendingUp,
  ShieldCheck, ArrowRight, Mail, UserCircle,
} from "lucide-react";
import PublicShell from "../components/PublicShell.jsx";
import BrandLogo from "../components/BrandLogo.jsx";

const FEATURES = [
  { icon: Users, title: "Employee directory", desc: "One record per person — role, department, salary, documents and company assets, always up to date." },
  { icon: CalendarCheck, title: "Attendance & leave", desc: "Clock-ins, lateness and absence at a glance, with leave requests routed to the right approver." },
  { icon: Banknote, title: "Payroll", desc: "Generate monthly pay slips with allowances and deductions, ready to review and download." },
  { icon: ClipboardList, title: "Work assignments", desc: "Hand out tasks, track progress and keep everyone accountable without chasing spreadsheets." },
  { icon: MessageSquare, title: "Team chat", desc: "Direct messages, a general channel and unread badges — conversations stay inside the company." },
  { icon: TrendingUp, title: "Progress reports", desc: "Monthly summaries of attendance, tasks and payroll, generated automatically for every employee." },
  { icon: ShieldCheck, title: "Roles & audit", desc: "Admin, HR, manager and employee views, plus a full audit log of who did what." },
  { icon: Mail, title: "Email outbox", desc: "Every system email is captured and inspectable — nothing leaves without a trace." },
];

const STEPS = [
  { n: "1", title: "Create your people", desc: "Add employees, assign roles, departments and salaries. Welcome emails go out automatically." },
  { n: "2", title: "Run the day", desc: "Attendance, leave approvals, task hand-offs and payroll — all from one dashboard." },
  { n: "3", title: "Watch it add up", desc: "Progress reports and the organization dashboard turn daily work into numbers you can act on." },
];

// Choose the circuit direction once per page load, then send the two lights
// opposite ways so the movement never settles into one predictable direction.
const REVERSE_GLOW_CIRCUIT = Math.random() < 0.5;

export default function Landing() {
  return (
    <PublicShell
      className="pub-shell-aurora pub-shell-landing"
      cta={<Link to="/about" className="btn btn-outline btn-sm pub-nav-cta">About us</Link>}
    >
      {/* Soft lights orbit the viewport edges behind the page content. */}
      <div className="pub-glow-field" aria-hidden="true">
        <span className={`pub-glow pub-glow-white${REVERSE_GLOW_CIRCUIT ? " pub-glow-reverse" : ""}`} />
        <span className={`pub-glow pub-glow-indigo${REVERSE_GLOW_CIRCUIT ? "" : " pub-glow-reverse"}`} />
      </div>

      {/* ── Hero ── */}
      <section className="pub-hero">
        <div className="pub-container pub-hero-grid">
          <div className="pub-hero-copy">
            <span className="pub-eyebrow">StaffSync · Employee Management System</span>
            <h1 className="pub-h1">Run your whole team from one <em>workspace</em>.</h1>
            <p className="pub-lead">
              StaffSync brings your people, attendance, leave, payroll, tasks, chat and
              progress reporting together — so managers decide faster and employees
              always know where they stand.
            </p>
            <div className="pub-hero-actions">
              <Link to="/login" className="btn btn-primary btn-lg">
                Sign in <ArrowRight size={18} />
              </Link>
              <Link to="/about" className="btn btn-outline btn-lg">About us</Link>
              <Link to="/contact" className="btn btn-outline btn-lg">Contact</Link>
            </div>
            <p className="pub-hero-note">Role-based access · Works on desktop and mobile · No setup required for the demo</p>
          </div>

          <div className="pub-hero-card" aria-hidden="true">
            <div className="pub-hero-card-head">
              <BrandLogo size={30} />
              <div>
                <div className="pub-hero-card-title">Organization Dashboard</div>
                <div className="pub-hero-card-sub">Live workforce analytics</div>
              </div>
            </div>
            <div className="pub-hero-stats">
              <div className="pub-hero-stat"><b>11</b><span>Employees</span></div>
              <div className="pub-hero-stat"><b>3</b><span>Pending leaves</span></div>
              <div className="pub-hero-stat"><b>2</b><span>Departments hiring</span></div>
            </div>
            <div className="pub-hero-bars">
              {[62, 38, 80, 47, 70, 55].map((h, i) => (
                <span key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── What it does ── */}
      <section className="pub-section">
        <div className="pub-container">
          <span className="pub-eyebrow">What it does</span>
          <h2 className="pub-h2">Everything an HR back office does — <em>in one place</em></h2>
          <p className="pub-section-lead">
            Built for small and mid-sized teams that have outgrown spreadsheets but
            not budgeted for enterprise HR suites.
          </p>
          <div className="pub-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="pub-feature">
                <div className="pub-feature-icon"><f.icon size={20} /></div>
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="pub-section pub-section-alt">
        <div className="pub-container">
          <span className="pub-eyebrow">How it works</span>
          <h2 className="pub-h2">Three steps to a running workspace</h2>
          <div className="pub-steps">
            {STEPS.map((s) => (
              <div key={s.n} className="pub-step">
                <div className="pub-step-num">{s.n}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="pub-hero-actions pub-steps-cta">
            <Link to="/login" className="btn btn-primary btn-lg">Try the demo <ArrowRight size={18} /></Link>
            <Link to="/contact" className="btn btn-outline btn-lg">Talk to us</Link>
          </div>
        </div>
      </section>

      {/* ── Closing CTA ── */}
      <section className="pub-closing">
        <div className="pub-container pub-closing-inner">
          <div>
            <h2 className="pub-h2">Ready to see it with <em>your own data</em>?</h2>
            <p className="pub-lead">Sign in with a demo account, or write to us about your team.</p>
          </div>
          <div className="pub-hero-actions">
            <Link to="/login" className="btn btn-lg pub-btn-invert">Sign in</Link>
            <Link to="/contact" className="btn btn-outline btn-lg pub-btn-outline-invert">Contact us</Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
