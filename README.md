# Staff Sync

Staff Sync is an Employee Management System for staff records, attendance, teams and payroll.

## Requirements

Node.js 20 or newer, and npm.

## Install

Run `npm install` at the root. It installs the root packages and the frontend and backend packages too.
Run `npm run install:all` to install both parts again.

## Environment

Copy the example file to create your settings file: `cp backend/.env.example backend/.env`. Then set these keys in `backend/.env`:

- `JWT_SECRET` — required. Use a long random string. Sign-in fails without it.
- `PORT` — backend port. Default is 5000. `MONGO_URI` — leave empty for the local database store; set it to use your own MongoDB.
- `CLIENT_URL` — public frontend address, for email links and cookies. `COOKIE_NAME` — sign-in cookie name. Default is `ems_token`.
- `COOKIE_SAMESITE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL` — optional.

## Run the app

Open two terminals. Start the backend on port 5000 with `cd backend && npm start`. Start the frontend on port 5173 with `cd frontend && npm run dev`. Open http://localhost:5173 in your browser.

## Demo accounts

The app creates these demo accounts on the first start: Admin `admin@ems.com` / `Admin@123`, HR `hr@ems.com` / `Hr@123456`, Manager `manager@ems.com` / `Manager@123`, Employee `ali@ems.com` / `Employee@123`.

## Database

On a normal clone the app keeps its own local database store, so data stays after a restart.
Set `MONGO_URI` to use your own MongoDB instead. In StackBlitz the app uses an in-memory
mock database with no download and no account. The mock holds demo data only, and a restart
clears it. StackBlitz uses a demo secret for login, so sign-in works with no secret file.

## Production build

Run `npm run build`, then `npm start`. The backend serves the frontend build and the API on port 5000.

## Developer start

Start both parts together with `npm run dev`.
