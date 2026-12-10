import http from "http";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

import connectDB, { closeDB } from "./config/database.js";
import { assertJwtSecret } from "./config/auth.js";
import router from "./routes/index.js";
import { protect } from "./middleware/auth.js";
import { sanitizeErrors, requestLogger, notFound, errorHandler } from "./middleware/errorHandler.js";
import { sameOriginGuard } from "./middleware/security.js";
import { initRealtime } from "./realtime.js";
import { migrateLegacyPayslips } from "./utils/files.js";
import { seedIfEmpty, ensureStaffEmployees, ensureOrgMasters, ensureSuperAdmin, ensureAssetCatalog, ensureDemoContent } from "./utils/seed.js";
import { sendLeaveDeadlineReminders } from "./utils/leaveReminders.js";
import Task from "./models/Task.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load backend/.env by absolute path so `npm start` (which runs from the repo
// root) does not miss it and fall back to the project-local persistent database.
dotenv.config({ path: path.join(__dirname, "../.env") });

// Fail at startup (not at first sign-in) when no secret is set outside demo mode.
assertJwtSecret();

const app = express();

app.use(requestLogger);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// A cookie-authenticated mutation from another site is refused before it can
// reach a controller. Reads are unaffected.
app.use(sameOriginGuard);
// Any 5xx leaving a controller is logged and replaced with a generic message,
// so internal details never reach the browser.
app.use(sanitizeErrors);
app.use(
  cors({
    // Default dev origin. When no CLIENT_URL is set (demo/dev/tunnel mode) we also
    // accept any origin the request carries — this keeps LAN access and Cloudflare
    // quick tunnels (https://*.trycloudflare.com) working without env changes.
    // With credentials enabled, every protected route still requires a valid session cookie.
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);

// Employee documents, CVs and profile photos are private: a signed-in session
// is required, so a leaked file URL alone is not enough to read it.
app.use("/uploads", protect, express.static(path.join(__dirname, "../uploads")));

app.use("/api", router);

const PORT = Number(process.env.PORT) || 5000;

const shutdown = async (signal) => {
  console.log(`\n[EMS] ${signal} received — closing MongoDB…`);
  try {
    await closeDB();
  } finally {
    process.exit(0);
  }
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

const start = async () => {
  const migrated = migrateLegacyPayslips();
  if (migrated) console.log(`[PAYSLIPS] moved ${migrated} legacy PDF(s) out of public uploads`);

  await connectDB();
  await seedIfEmpty();
  await ensureStaffEmployees();
  await ensureOrgMasters();
  await ensureAssetCatalog();
  await ensureSuperAdmin();
  // Insert-only demo rows for Teams, Recruitment, Leave and WFH approvals.
  await ensureDemoContent();

  // A completed assignment is 100% done by definition. Older records could be
  // left at their last assignee-reported percentage when they were signed off.
  const repairedTasks = await Task.updateMany(
    { status: "completed", progress: { $ne: 100 } },
    { $set: { progress: 100 } }
  );
  if (repairedTasks.modifiedCount) {
    console.log(`[TASKS] corrected progress on ${repairedTasks.modifiedCount} completed task(s)`);
  }

  if (process.env.NODE_ENV === "production") {
    const dist = path.join(__dirname, "../../frontend/dist");
    app.use(express.static(dist));
    app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  // Registered after the SPA fallback so a client-side route is not answered
  // with a JSON 404 in production. Unknown /api paths still get JSON.
  app.use(notFound);
  app.use(errorHandler);

  // Socket.io shares this HTTP server so chat and notifications are pushed over
  // a WebSocket instead of being polled.
  const server = http.createServer(app);
  initRealtime(server);

  // Bind to every interface (0.0.0.0) so cloudflared — which connects to the host's
  // network stack, not loopback — can reach the origin. Without this the server listens
  // only on localhost and the tunnel returns 502 even though localhost:5000 works.
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`\n[EMS] Server running at http://0.0.0.0:${PORT} (and http://localhost:${PORT})\n`);

    // Check twice an hour (and once shortly after startup) for pending leave
    // requests that are within two days of their start-date deadline.
    const runLeaveReminders = () => {
      sendLeaveDeadlineReminders()
        .then((count) => { if (count) console.log(`[LEAVE REMINDERS] sent for ${count} request(s)`); })
        .catch((err) => console.error("[LEAVE REMINDERS]", err.message));
    };
    setTimeout(runLeaveReminders, 4000);
    setInterval(runLeaveReminders, 30 * 60 * 1000);
  });
};

start();
