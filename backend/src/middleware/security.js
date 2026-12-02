import rateLimit from "express-rate-limit";

const jsonMessage = (message) => ({ message });

const limiter = ({ windowMs, limit, message, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests,
    message: jsonMessage(message),
  });

// Sign-in: only failed attempts count, so a busy shared office IP can still log
// everyone in while a password-guessing burst is stopped.
export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  message: "Too many failed sign-in attempts. Please wait 15 minutes and try again.",
});

// Password reset: prevents the public endpoint from being used to spam an
// inbox or exhaust the outbox collection.
export const forgotPasswordLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Too many reset requests. Please wait 15 minutes before trying again.",
});

export const resetPasswordLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: "Too many password changes from this address. Please wait 15 minutes.",
});

// The contact form is signed out and sends email, so it needs its own bucket.
export const contactLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: "Too many messages sent. Please try again in an hour.",
});

const configuredOrigins = () =>
  String(process.env.CLIENT_URL || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try {
        return new URL(value).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

// Cookie authentication is only safe against CSRF if a state-changing request
// cannot be sent from another site. Requests without an Origin header (curl,
// native clients, server-to-server) are allowed; browsers must prove they came
// from this host, the configured client origin, or a loopback dev server.
export const sameOriginGuard = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.headers.origin;
  if (!origin) return next();

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    return res.status(403).json({ message: "Request blocked: invalid origin" });
  }

  const forwardedHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  const requestHost = (forwardedHost || req.headers.host || "").toLowerCase();
  if (originHost.toLowerCase() === requestHost) return next();

  if (configuredOrigins().includes(origin)) return next();

  // Vite serves the frontend on a different loopback port than the API. This
  // only relaxes the check for local development hosts, never for a real domain.
  if (LOOPBACK_HOST.test(originHost)) return next();

  return res.status(403).json({ message: "Request blocked: unexpected origin" });
};
