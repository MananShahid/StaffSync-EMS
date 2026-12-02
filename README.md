# EMS — Employee Management System

A full-stack employee management workspace: people records, attendance, leave and
WFH approvals (manager acknowledgement, then final HR/admin decision), task
assignment, payroll with PDF pay slips, recruitment, assets,
teams, chat, complaints, appraisals and role-scoped dashboards.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 6, Vite 6, Recharts, Lucide icons |
| Backend | Node.js (ESM), Express 4, Mongoose 8, JWT cookie sessions |
| Database | Project-local persistent MongoDB (`mongodb-memory-server`, WiredTiger files under `backend/data/ems/mongodb`) or any MongoDB via `MONGO_URI` |
| Email | Nodemailer when SMTP is configured; otherwise every message is captured in the in-app Email Outbox |
| PDF | PDFKit (pay slips) |

## Quick start

```bash
npm run install:all      # root + backend + frontend dependencies
npm run dev              # backend :5000 and Vite :5173 together
```

Open http://localhost:5173. The database seeds itself on first run with demo
organisation data, employees, attendance and payroll.

Demo accounts (seeded, already onboarded):

| Role | Email | Password |
|---|---|---|
| Admin (super admin) | admin@ems.com | Admin@123 |
| HR | hr@ems.com | Hr@123456 |
| Manager | manager@ems.com | Manager@123 |
| Employee | ali@ems.com | Employee@123 |

New accounts created in the app are issued a temporary password and must set
their own before the workspace unlocks.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Backend + frontend with watch/hot reload |
| `npm run dev:backend` / `npm run dev:frontend` | One side only |
| `npm run build` | Production frontend build into `frontend/dist` |
| `npm start` | Serve the built frontend and API from Express on `PORT` |

Run the backend directly with `cd backend && npm start`, or seed explicitly with
`npm run seed` inside `backend/`.

## Environment

Backend settings live in `backend/.env` (see `backend/.env.example`). The
important ones:

- `JWT_SECRET` — unique random secret; required.
- `CLIENT_URL` — public frontend origin, used for links in emails and the CORS
  allow-list. Leave unset for the same-origin Vite proxy/dev setup.
- `COOKIE_NAME` — session cookie name (default `ems_token`).
- `COOKIE_SAMESITE` — optional override; defaults to `lax` for same-site
  deployments and `none` (with `Secure`) when `CLIENT_URL` points elsewhere.
- `MONGO_URI` — optional external MongoDB; unset uses the local data folder.
- `SMTP_*`, `MAIL_FROM` — optional SMTP delivery; without them mail is captured
  in the Email Outbox (super admin only).

## Layout

```
backend/
  src/
    controllers/   Route handlers (auth, employees, attendance, leave, payroll, ...)
    middleware/    JWT auth, role gates, rate limits, origin guard, error handling
    models/        Mongoose schemas and indexes
    routes/        The /api route table
    utils/         Seed data, email templates, payroll maths, payslip PDF, files
  data/            Local MongoDB + private pay-slip PDFs (gitignored)
  uploads/         Employee documents, CVs and avatar images (served to signed-in users)
frontend/src/
  pages/           One component per route, lazy-loaded
  components/      Shell, sidebar, topbar, shared UI, error boundary
  context/         Session and polling/data providers
  lib/api.js       fetch wrapper with the single 401 handler
```

## Security notes

- Sessions are HttpOnly cookies carrying a token version and a per-device
  session id. Signing out ends only that device; a password change or admin
  reset ends every device.
- Passwords require at least 8 characters with a letter and a number; admin
  resets issue a generated temporary password and force a change at sign-in.
- Login, forgot-password, reset-password and the contact form are rate limited.
- State-changing requests are rejected when the browser sends a foreign
  `Origin`.
- Uploaded documents require a signed-in session, and pay slips are only served
  by an ownership-checked download route.
- Internal 5xx error details are logged server-side and replaced with a generic
  message in responses.

## Manual tunnel runbook

`manual-run.md` documents the Cloudflare quick-tunnel workflow (backend binding,
tunnel creation and verification) used for demos on another device.
