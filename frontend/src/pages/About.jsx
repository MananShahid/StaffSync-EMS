import { Link } from "react-router-dom";
import { Users, Building2, ShieldCheck, ArrowRight } from "lucide-react";
import PublicShell from "../components/PublicShell.jsx";

const PILLARS = [
  {
    icon: Users,
    title: "Built around people",
    desc: "A single record per employee — contracts, documents, assets, salary history and leave balances — so HR stops reconciling five different files.",
  },
  {
    icon: Building2,
    title: "Built for managers",
    desc: "Approvals, assignments and analytics designed for decisions in seconds, not evenings spent in spreadsheets.",
  },
  {
    icon: ShieldCheck,
    title: "Built to be trusted",
    desc: "Role-based access, an audit log of every sensitive action and emails captured in an inspectable outbox.",
  },
];

const FACTS = [
  { k: "4", v: "role types — admin, HR, manager, employee" },
  { k: "8", v: "core modules, from attendance to progress reports" },
  { k: "100%", v: "of system emails visible in the outbox" },
];

export default function About() {
  return (
    <PublicShell
      className="pub-shell-aurora"
      cta={<Link to="/contact" className="btn btn-outline btn-sm pub-nav-cta">Contact</Link>}
    >
      <section className="pub-hero pub-hero-slim">
        <div className="pub-container">
          <span className="pub-eyebrow">About us</span>
          <h1 className="pub-h1">The back office your team <em>actually</em> needs.</h1>
          <p className="pub-lead">
            StaffSync — the Employee Management System — is a focused workspace for small
            and mid-sized companies: people, time, pay and communication in one
            place, without enterprise price tags or month-long rollouts.
          </p>
        </div>
      </section>

      <section className="pub-section">
        <div className="pub-container">
          <div className="pub-features pub-features-2">
            {PILLARS.map((p) => (
              <div key={p.title} className="pub-feature">
                <div className="pub-feature-icon"><p.icon size={20} /></div>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pub-facts">
            {FACTS.map((f) => (
              <div key={f.k} className="pub-fact">
                <b>{f.k}</b>
                <span>{f.v}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pub-section pub-section-alt">
        <div className="pub-container pub-closing-inner">
          <div>
            <h2 className="pub-h2">Want the tour?</h2>
            <p className="pub-lead">Sign in with a demo account, or ask us anything directly.</p>
          </div>
          <div className="pub-hero-actions">
            <Link to="/login" className="btn btn-primary btn-lg">Sign in <ArrowRight size={18} /></Link>
            <Link to="/contact" className="btn btn-outline btn-lg">Contact us</Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
