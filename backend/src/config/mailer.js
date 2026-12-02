import nodemailer from "nodemailer";

// Email transport strategy:
//  1. If SMTP is configured -> send via nodemailer (Brevo/Gmail/etc.)
//  2. Otherwise -> capture the message into the in-app Outbox (Email collection) so
//     the notification system is fully demonstrable without any SMTP account.

let transporter = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  console.log("[MAIL] SMTP transport configured:", process.env.SMTP_HOST);
} else {
  console.log("[MAIL] No SMTP configured → emails will be captured in the in-app Outbox");
}

export const sendMail = async ({ to, subject, html, text }) => {
  const payload = {
    from: process.env.MAIL_FROM || "StaffSync <no-reply@staffsync.app>",
    to,
    subject,
    html,
    text: text || html?.replace(/<[^>]+>/g, " "),
  };

  if (transporter) {
    const info = await transporter.sendMail(payload);
    return { delivered: true, id: info.messageId, preview: null };
  }
  return { delivered: false, id: null, preview: nodemailer.getTestMessageUrl?.(payload) || null };
};
