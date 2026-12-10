# Staff Sync — Employee Management System

Staff Sync is an employee management (EMS) web app for a small team. It holds employee records, attendance, leave and work-from-home approvals, tasks, teams, payroll with PDF pay slips, recruitment, assets, appraisals and chat. Every screen is scoped by role: admin, HR, manager and employee. The app UI shows the name as "StaffSync".

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 6, Vite 6, Recharts, Lucide icons |
| Backend | Node.js (ESM), Express 4, Mongoose 8, Socket.io, JWT cookie sessions |
| Database | Local MongoDB under `backend/data/ems/mongodb` (database `ems`), or any MongoDB through `MONGO_URI` |
| Email / PDF | Nodemailer when SMTP is set, else the in-app Outbox. PDFKit for pay slips |

## Requirements

- Node.js 20 or newer (tested on Node 26) and npm 10 or newer. The backend dev watcher needs Node 18.11 or newer.

## Install

```bash
git clone https://github.com/MananShahid/staffsync-ems.git
cd staffsync-ems
npm run install:all
```

## Run

```bash
npm run dev
```

This starts the backend on port **5000** and the Vite dev server on port
**5173**. Open http://localhost:5173. Vite sends `/api`, `/uploads` and
`/socket.io` to the backend, so the browser stays on one origin.

- `npm run dev:backend` — backend only, with a file watcher on `backend/src`
- `npm run dev:frontend` — Vite dev server only
- `npm start` — serve the built frontend and the API from Express on `PORT`

The first start writes demo data (about 10 seconds). The data stays in `backend/data/ems/mongodb` across restarts.

## Demo logins

These accounts come from `backend/src/utils/seed.js`. The passwords are fixed in
that file, not in `.env`.

| Role | Email | Password |
|---|---|---|
| Admin (super admin) | admin@ems.com | Admin@123 |
| HR | hr@ems.com | Hr@123456 |
| Manager | manager@ems.com | Manager@123 |
| Employee | ali@ems.com | Employee@123 |
| Employee | ahmed@ems.com | Employee@123 |

The other seeded employees (zainab, bilal, sana, usman, hira, ayesha at `@ems.com`) use `Employee@123`. New accounts must set their own password at first sign-in.

## Environment

Copy `backend/.env.example` to `backend/.env` and set your own values. `backend/.env` is never committed; only the example file is in git.

Required: `JWT_SECRET` — a long random string. Sign-in fails without it.

Optional: `PORT` (default `5000`), `MONGO_URI` (empty means local `backend/data/`), `CLIENT_URL` (public frontend origin), `COOKIE_NAME` (default `ems_token`), `COOKIE_SAMESITE` (default `lax`), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (email), `CLOUDINARY_*` (file storage), `GEMINI_API_KEY` (optional AI helper).

## Build for production

```bash
npm run build
npm start
```

`npm run build` makes the frontend build in `frontend/dist`. `npm start` sets `NODE_ENV=production` and runs the backend, which serves `frontend/dist` and sends `index.html` for every client-side route. `frontend/dist` is not in git, so build first.

## Update from GitHub

```bash
git fetch origin
git switch main
git pull --ff-only origin main
```

Run `npm run install:all` again if a `package*.json` file changed.

## Folder layout

```
backend/        Express API, models, seed data, uploads, local database
frontend/       React app and Vite config. Build output goes to frontend/dist
_not_required/  Local archive (docx, scripts, cloudflared.exe, logs). Not in git
```

## Share the app with another device

The tunnel tools sit in the local archive, so a fresh clone does not have them. Double-click `_not_required/start-tunnel.bat`, or run `./_not_required/cloudflared.exe tunnel --url http://localhost:5173`. The URL is random on every run, so read it from the log. `manual-run.md` and `AGENTS.md` hold the full steps and the checks.

## Ignored

Git keeps these out, because they are rebuilt, local, private or junk:

- `node_modules/` and `frontend/dist/` — installed packages and build output.
- `backend/data/` and `backend/uploads/` — local MongoDB store and user files.
- `.env` files — secrets. Only `backend/.env.example` is tracked.
- `_not_required/` — archive of files the app does not need (binaries, docx, tunnel secret).
- `.freebuff/` and `.cloud-attachments/` — agent temp files.
- Logs, archives, backups and OS or editor junk.
