import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MapPin, Clock, Send, CheckCircle2, AlertCircle } from "lucide-react";
import PublicShell from "../components/PublicShell.jsx";
import api from "../lib/api.js";

export default function Contact() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      await api.post("/api/contact", form);
      setStatus("sent");
    } catch (err) {
      setError(err.message || "Could not send your message. Please try again.");
      setStatus("error");
    }
  };

  return (
    <PublicShell className="pub-shell-aurora">
      <section className="pub-hero pub-hero-slim">
        <div className="pub-container">
          <span className="pub-eyebrow">Contact</span>
          <h1 className="pub-h1">Talk to the team.</h1>
          <p className="pub-lead">
            Questions, feedback or a live demo for your company — send a note and
            we'll reply by email.
          </p>
        </div>
      </section>

      <section className="pub-section">
        <div className="pub-container pub-contact-grid">
          {/* ── Form ── */}
          <div className="card pub-contact-card">
            {status === "sent" ? (
              <div className="pub-contact-done">
                <CheckCircle2 size={44} />
                <h2>Message sent</h2>
                <p>Thanks for reaching out — we'll get back to you at the email you provided.</p>
                <div className="pub-hero-actions">
                  <button className="btn btn-outline" onClick={() => { setForm({ name: "", email: "", subject: "", message: "" }); setStatus("idle"); }}>
                    Send another
                  </button>
                  <Link to="/about" className="btn btn-primary">About us</Link>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 className="card-title">Send a message</h2>
                {status === "error" && (
                  <div className="auth-error"><AlertCircle size={15} /> {error}</div>
                )}
                <div className="form-row">
                  <div className="field">
                    <label className="label" htmlFor="c-name">Your name</label>
                    <input id="c-name" className="input" value={form.name} onChange={set("name")} placeholder="Jane Cooper" required maxLength={80} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="c-email">Email</label>
                    <input id="c-email" className="input" type="email" value={form.email} onChange={set("email")} placeholder="jane@company.com" required />
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="c-subject">Subject</label>
                  <input id="c-subject" className="input" value={form.subject} onChange={set("subject")} placeholder="What is it about? (optional)" maxLength={140} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="c-message">Message</label>
                  <textarea id="c-message" className="textarea" rows={6} value={form.message} onChange={set("message")} placeholder="Tell us a little about your team…" required minLength={10} />
                </div>
                <button className="btn btn-primary btn-block" type="submit" disabled={status === "sending"}>
                  <Send size={16} /> {status === "sending" ? "Sending…" : "Send message"}
                </button>
              </form>
            )}
          </div>

          {/* ── Info ── */}
          <aside className="pub-contact-aside">
            <div className="card pub-contact-info">
              <h3>Reach us directly</h3>
              <div className="pub-contact-row"><Mail size={17} /><span>admin@ems.com<br /><small>Replies within one business day</small></span></div>
              <div className="pub-contact-row"><MapPin size={17} /><span>Remote-first team<br /><small>Serving teams everywhere</small></span></div>
              <div className="pub-contact-row"><Clock size={17} /><span>Mon–Fri, 9:00–17:00<br /><small>Async the rest of the time</small></span></div>
            </div>
            <div className="card pub-contact-info">
              <h3>Prefer to explore first?</h3>
              <p className="pub-muted">The demo workspace is open — no signup needed.</p>
              <div className="pub-hero-actions pub-contact-cta">
                <Link to="/login" className="btn btn-primary btn-block">Sign in</Link>
                <Link to="/about" className="btn btn-outline btn-block">About us</Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </PublicShell>
  );
}
