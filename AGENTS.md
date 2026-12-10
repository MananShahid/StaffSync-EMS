# How to run this project (EMS — follow exactly)

When the user asks to "run the project", "start the servers", or to share the app
for access from any device, follow this exact sequence. It was verified working
end-to-end on this machine (Windows, Git Bash, Node v24).

## Stack facts

- Backend: Express + in-memory MongoDB (mongodb-memory-server). Port **5000**.
  Auto-seeds demo data on start when `MONGO_URI` is unset. **Data resets on every
  backend restart** — this is expected.
- Backend dev script: `backend/package.json` uses **`node --watch-path=./src`**,
  not `node --watch`. Node's plain `--watch` follows the whole module graph,
  including `node_modules`; on Windows the first login lazily reads
  `iconv-lite`'s `encodings/dbcs-data.js`, that read fires a change event, and the
  server restarts mid-request — the browser sees `ECONNRESET`/`ECONNREFUSED` from
  the Vite proxy and the first sign-in fails. Writes in `backend/data` (local
  MongoDB files) and `backend/uploads` trigger the same thing. `--watch-path`
  scopes watching to `src/` only, so keep it; `dev:watch-all` keeps the old
  broad behaviour if it is ever needed. `--watch-path` is macOS/Windows only —
  on Linux use `npm start` (no watcher).
- Frontend: Vite dev server, port **5173**, proxies `/api`, `/uploads` and
  `/socket.io` (WebSocket) to `http://localhost:5000`. Config already has
  `host: true`, `allowedHosts: true`.
- Public access from any device/network: Cloudflare quick tunnel via
  `_not_required/cloudflared.exe`. No account needed. The tunnel URL
  is **random on every run** — always read the fresh URL from the log.

## Startup sequence (exact order)

### 0. Clean slate (always do this first)

```bash
taskkill //F //IM node.exe 2>/dev/null; taskkill //F //IM cloudflared.exe 2>/dev/null
sleep 4
```
Note: a `mongod.exe` Windows service may exist — leave it alone, it is not ours.
Verify ports are free: `netstat -ano | grep -E ":5000|:5173" | grep -i listen`.

### 1. Start backend — run_terminal_command with process_type=BACKGROUND

```bash
cd backend && node src/index.js </dev/null > backend-run.log 2>&1 & echo "backend pid $!"
```

- **Always `</dev/null`** — without it, inherited pipes make the process hang.
- **Always use BACKGROUND process type.** Do not launch inside a SYNC command
  with sleeps; those time out and leave zombies.

### 2. Wait for backend readiness (SYNC command)

Wait ~16 seconds, then verify BOTH:
- `cat backend/backend-run.log` ends with `[EMS] Server running at http://0.0.0.0:5000`
- Live probe:
  ```bash
  curl -s --connect-timeout 4 --max-time 12 -w "\nHTTP %{http_code}\n" \
    http://127.0.0.1:5000/api/auth/login -X POST \
    -H "Content-Type: application/json" \
    -d '{"email":"admin@ems.com","password":"Admin@123"}'
  ```
  Expect `HTTP 200` in under 1 second. If it hangs/000, something is broken —
  do not continue; debug the backend first.

### 3. Start frontend — BACKGROUND

```bash
cd frontend && node node_modules/vite/bin/vite.js --port 5173 --strictPort </dev/null > frontend-run.log 2>&1 & echo "frontend pid $!"
```

Wait ~10s, then verify: `curl http://localhost:5173/` → HTTP 200, and the proxy:
`curl -X POST http://localhost:5173/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@ems.com","password":"Admin@123"}'` → 200.

### 4. Start the tunnel — BACKGROUND, from project root

```bash
./_not_required/cloudflared.exe tunnel --url http://localhost:5173 --loglevel info </dev/null > tunnel-run.log 2>&1 & echo "tunnel pid $!"
```

### 5. Read the fresh tunnel URL (SYNC, poll)

Poll `tunnel-run.log` every ~6s (up to ~90s) until it contains `Visit it at`,
then extract the URL, excluding `api.trycloudflare.com`:

```bash
grep -iE "https://[a-z0-9-]+\.trycloudflare\.com" tunnel-run.log | grep -v "api.trycloudflare" | tail -1
```

Also confirm `Registered tunnel connection` appears in the log.

### 6. Verify end-to-end through the tunnel (required before reporting)

```bash
TUNNEL="<url from step 5>"
curl -s -o /dev/null -w "%{http_code}\n" "$TUNNEL/"                                   # expect 200
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$TUNNEL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ems.com","password":"Admin@123"}'                              # expect 200
```

Only then report the URL to the user.

## Invariants — never break these

1. The HTTP server in `backend/src/index.js` (`server.listen(PORT, "0.0.0.0", ...)`,
   which Socket.io shares) must bind to 0.0.0.0 — binding to localhost only breaks
   tunnel access (origin unreachable → 502).
2. Never pass a **function** to the `cors({ origin })` option. The `cors` package
   treats a function as an async callback API and hangs **every** request if it
   never calls `callback()`. Current correct config:
   `origin: process.env.CLIENT_URL || true` with `credentials: true`.
3. Same-origin note: browser → tunnel → Vite → `/api` is same-origin (Vite proxies
   server-side), so cookie auth works without extra CORS changes.

## Recovery

- A `/api` request through the tunnel times out but root loads → backend died or
  is hung: kill the PID listening on 5000 only
  (`netstat -ano | grep ":5000" | grep -i listen` → `taskkill //F //PID <pid>`),
  then redo steps 1–2.
- Tunnel creation fails with `context deadline exceeded` → first kill cloudflared,
  wait a few seconds, and redo step 4 (sometimes a transient Cloudflare hiccup).
  If it fails **repeatedly** (every attempt, ~15s timeout, even after a 60s backoff),
  use the API workaround in the next section — it is verified working.

## Workaround: quick tunnel creation times out (verified 2026-10-07)

Symptom: `cloudflared tunnel --url` fails 100% of the time with
`failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel":
context deadline exceeded`, while the local stack is healthy. Diagnosis that
matters:

- `curl -4 -X POST https://api.trycloudflare.com/tunnel -H "Content-Type: application/json" -d '{}'`
  returns **HTTP 200** with a real hostname + secret in <1s → the API is fine, the
  host's network is fine, and it is **not** rate limiting. Only cloudflared's own
  request hangs. Disabling Go HTTP/2 (`GODEBUG=http2client=0`) does not help, and
  running the binary under a different filename does not help (so it is not a
  firewall rule). cloudflared's own prechecks still report `Environment is healthy`.

Fix — create the tunnel with curl, then run cloudflared against those credentials:

```bash
# 1. create the quick tunnel via the API (no cloudflared involved)
curl -4 -s --max-time 25 -X POST https://api.trycloudflare.com/tunnel \
  -H "Content-Type: application/json" -d '{}' > quick-tunnel.json

# 2. write cloudflared's credentials file + remember the hostname
node -e "
const r = require('./quick-tunnel.json').result;
require('fs').writeFileSync('qt-creds.json', JSON.stringify({
  AccountTag: r.account_tag, TunnelSecret: r.secret,
  TunnelID: r.id, TunnelName: r.name }, null, 2));
require('fs').writeFileSync('qt-hostname.txt', r.hostname);"

# 3. run the tunnel with those credentials (BACKGROUND)
TID=$(node -e "console.log(require('./quick-tunnel.json').result.id)")
./_not_required/cloudflared.exe tunnel run --credentials-file ./qt-creds.json \
  --url http://localhost:5173 "$TID" </dev/null > tunnel-run.log 2>&1 &

# 4. wait for `Registered tunnel connection`, then read the URL
cat qt-hostname.txt          # e.g. https://<words>.trycloudflare.com
```

Then do step 6 verification against `https://$(cat qt-hostname.txt)`.

Notes: `quick-tunnel.json` / `qt-creds.json` **contain a tunnel secret** — they are
listed in `.gitignore`; delete them when done. The public URL comes from the API
response (`hostname`), so `grep`-ing step 5 is not used in this path. One tunnel
created via curl can only be run once; if cloudflared exits, redo steps 1–3 to get
a fresh hostname.
- Or simply tell the user to double-click `_not_required/start-tunnel.bat` which opens
  all three windows manually.

## Demo logins (auto-seeded)

| Role | Email | Password |
|---|---|---|
| Admin | admin@ems.com | Admin@123 |
| HR | hr@ems.com | Hr@123456 |
| Manager | manager@ems.com | Manager@123 |
| Employee | ali@ems.com | Employee@123 |
| Employee | ahmed@ems.com | Employee@123 |
