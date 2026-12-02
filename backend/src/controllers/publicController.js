import Email from "../models/Email.js";
import { sendMail } from "../config/mailer.js";

// POST /api/contact  (public — no auth)
// Used by the marketing site's Contact page. The inquiry is delivered via the
// normal mail pipeline (SMTP if configured, otherwise captured in the in-app
// Email Outbox where admin/HR can read it).
export const submitContact = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim();
    const subject = String(req.body?.subject || "Website inquiry").trim();
    const message = String(req.body?.message || "").trim();

    if (!name || name.length > 80) return res.status(400).json({ message: "Please provide your name (max 80 characters)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Please provide a valid email address." });
    if (!message || message.length < 10) return res.status(400).json({ message: "Please write a message of at least 10 characters." });
    if (message.length > 4000 || subject.length > 140) return res.status(400).json({ message: "Message or subject is too long." });

    const html = `
      <h2 style="margin:0 0 12px">New contact form submission</h2>
      <p><b>From:</b> ${name} &lt;${email}&gt;</p>
      <p><b>Subject:</b> ${subject}</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:14px 0" />
      <p style="white-space:pre-wrap">${message.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
    `;

    const result = await sendMail({
      to: process.env.CONTACT_INBOX || "admin@ems.com",
      subject: `[StaffSync Contact] ${subject}`,
      html,
    });

    await Email.create({
      to: process.env.CONTACT_INBOX || "admin@ems.com",
      subject: `[StaffSync Contact] ${subject} — ${name} <${email}>`,
      body: html,
      status: result.delivered ? "sent" : "captured",
      provider: result.delivered ? "smtp" : "outbox",
      error: result.error || undefined,
    });

    res.status(201).json({ message: "Thanks for reaching out — we'll get back to you soon." });
  } catch (err) {
    console.error("[CONTACT] submission failed:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again later." });
  }
};
