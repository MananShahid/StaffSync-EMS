# Employee Management System — Run Manual (Cloudflare Quick Tunnel)

> Tunnel files now live in `_not_required/`: `_not_required/start-tunnel.bat` and `_not_required/cloudflared.exe`.

A complete, copy-paste runbook for launching the app (backend + frontend) and exposing
it to any device on any network through a Cloudflare quick tunnel.

Stack facts (verified working):
- Backend: Express + project-local persistent MongoDB (mongodb-memory-server,
  WiredTiger), port **5000**. Data files live under **`backend/data/ems/mongodb`**
  and the database is named **`ems`**. It auto-seeds only when empty and persists
  across backend restarts. Leave `MONGO_URI` blank to use this local store.
- Frontend: Vite dev server, port **5173**, proxies `/api` and `/uploads` to
  `http://localhost:5000`.
- Public access: Cloudflare quick tunnel via `_not_required/cloudflared.exe`.
  Tunnel URL is **random per run** — always read the fresh URL from the log.
- Auth isolation: this project uses the cookie name **`ems_token`** (configurable
  through `COOKIE_NAME`) and must keep its own unique `JWT_SECRET`. Never reuse a
  generic `token` cookie name or another project's secret. Cookies are scoped by
  host, not port, so use separate browser profiles or `localhost` vs `127.0.0.1`
  when running another project concurrently.

---

## 0. Clean slate (always do this first)

```bat
taskkill //F //IM node.exe 2>/dev/null
taskkill //F //IM cloudflared.exe 2>/dev/null
taskkill //F //IM cfd-probe.exe 2>/dev/null
sleep 4
```

Verify ports are free (should print nothing):
```bat
netstat -ano | findstr /I ":5000" | findstr /I "listen"
netstat -ano | findstr /I ":5173" | findstr /I "listen"
```

---

## 1. Start the backend (BACKGROUND)

Run from the project root:

```bat
cd backend
node src/index.js <NUL > backend-run.log 2>&1 &
echo backend pid %!
```

**Why `<NUL`:** without it, inherited pipes can stall the backgrounded process.
**Why BACKGROUND:** never launch this inside a synchronous command — it times out and
leaves a zombie.

After ~16 seconds, confirm BOTH:

```bat
type backend\backend-run.log
```
must end with:

```text
[EMS] Server running at http://0.0.0.0:5000 (and http://localhost:5000)
```

Live probe (expect HTTP 200 in under 1 second):

```bat
curl -s --connect-timeout 4 --max-time 12 -X POST http://127.0.0.1:5000/api/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"admin@ems.com\",\"password\":\"Admin@123\"}"
```
If it hangs / returns `000`, stop — debug the backend before continuing.

---

## 2. Start the frontend (BACKGROUND)

```bat
cd frontend
node node_modules/vite/bin/vite.js --port 5173 --strictPort <NUL > frontend-run.log 2>&1 &
echo frontend pid %!
```

Wait ~10 seconds, then confirm:

```bat
curl -s -o /dev/null -w "root HTTP %{http_code}\n" http://localhost:5173/
curl -s -o /dev/null -w "proxy HTTP %{http_code}\n" -X POST http://localhost:5173/api/auth/login ^
  -H "Content-Type: application/json" -d "{\"email\":\"admin@ems.com\",\"password\":\"Admin@123\"}"
```

Both must be `200`.

---

## 3. Start the Cloudflare quick tunnel (BACKGROUND)

```bat
cd /d %~dp0
./_not_required/cloudflared.exe tunnel --url http://localhost:5173 --loglevel info <NUL > tunnel-run.log 2>&1 &
echo tunnel pid %!
```

Wait up to ~90 seconds, polling:

```bat
for /f "tokens=1" %%p in ('ping -n 1 -w 6000 127.0.0.1 ^| findstr /R /C:"Pinging"') do @(
  set tried=0
  :poll
  set /a tried+=1
  findstr /I "Visit it at" tunnel-run.log >nul && goto :gotit
  if %tried% geq 15 ( echo TIMEOUT waiting for tunnel URL & goto :eof )
  timeout /t 6 /nobreak >nul
  goto :poll
)
:gotit
findstr /I "https://.*\.trycloudflare\.com" tunnel-run.log | findstr /V "api.trycloudflare" | tail -1
findstr /I "Registered tunnel connection" tunnel-run.log | tail -1
```

That prints the public URL, e.g. `https://<random-words>.trycloudflare.com`.

---

## 4. Verify end-to-end through the tunnel (required before reporting)

```bat
set TUNNEL=https://<url printed in step 3>

curl -s -o /dev/null -w "root through tunnel: %{http_code}\n" "%TUNNEL/"
curl -s -o /dev/null -w "login through tunnel: %{http_code}\n" -X POST "%TUNNEL%/api/auth/login" ^
  -H "Content-Type: application/json" -d "{\"email\":\"admin@ems.com\",\"password\":\"Admin@123\"}"
```

Only when both are `200` is the session live.

---

## 5. The two invariants — never break these

### Invariant 1 — backend must bind to 0.0.0.0
`backend/src/index.js` must call `app.listen(PORT, "0.0.0.0", ...)`.
A localhost-only bind breaks tunnel access: the tunnel's connections to the origin
time out (502), even though `localhost:5000` works fine.

### Invariant 2 — never pass a function to `cors({ origin })`
The `cors` package treats a function `origin` as an async callback API and waits forever
for `callback()` to be called. My `corsOrigin(req)` never called any callback, so every
API request hung — that is why API calls timed out while `/` still loaded.
Correct config:

```js
app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);
```

### Same-origin note
Browser → tunnel → Vite → `/api` is same-origin (Vite proxies server-side), so cookie
authentication works through the tunnel without any CORS tweaks.

---

## 6. Emergency fallback — quick tunnel creation times out (verified 2026-10-07)

Symptom: `cloudflared tunnel --url` fails 100% of the time with
`failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": context
deadline exceeded`, while the local stack is healthy.

Diagnosis that matters:
- `curl -4 -X POST https://api.trycloudflare.com/tunnel -H "Content-Type: application/json" -d '{}'` returns **HTTP 200** with a real hostname + secret in <1s → the API and the host's network are fine, and it is NOT rate limiting.
- Disabling Go HTTP/2 (`GODEBUG=http2client=0`) does not help; renaming the binary does not help (so it is not a firewall rule). cloudflared's own prechecks still report `Environment is healthy`.

Fix — create the tunnel with curl, then run cloudflared against those credentials:

```bat
curl -4 -s --max-time 25 -X POST https://api.trycloudflare.com/tunnel ^
  -H "Content-Type: application/json" -d '{}' > quick-tunnel.json

node -e ^
"const r = require('./quick-tunnel.json').result; require('fs').writeFileSync('qt-creds.json', JSON.stringify({ AccountTag: r.account_tag, TunnelSecret: r.secret, TunnelID: r.id, TunnelName: r.name }, null, 2)); require('fs').writeFileSync('qt-hostname.txt', r.hostname);"

set TID=%node -e "console.log(require('./quick-tunnel.json').result.id)"
./_not_required/cloudflared.exe tunnel run --credentials-file ./qt-creds.json ^
  --url http://localhost:5173 %TID% <NUL > tunnel-run.log 2>&1 &
echo tunnel pid %!

cat qt-hostname.txt          # e.g. https://<words>.trycloudflare.com
```

Then do step 4 verification against `https://$(cat qt-hostname.txt)`.

Notes:
- `quick-tunnel.json` / `qt-creds.json` **contain a tunnel secret** — listed in
  `.gitignore`; delete them when done.
- The public URL comes from the API response (`hostname`); `grep`-ing step 3 is not used
  in this path.
- One tunnel created via curl can only be run once; if cloudflared exits, redo steps 1–3
  to get a fresh hostname.

---

## 7. Demo logins (auto-seeded)

| Role | Email | Password |
|---|---|---|
| Admin | admin@ems.com | Admin@123 |
| HR | hr@ems.com | Hr@123456 |
| Manager | manager@ems.com | Manager@123 |
| Employee | ali@ems.com | Employee@123 |
| Employee | ahmed@ems.com | Employee@123 |

---

## 8. Handy shell equivalents for a Linux/macOS terminal

```bash
# All three services
taskkill //F //IM node.exe 2>/dev/null; taskkill //F //IM cloudflared.exe 2>/dev/null; sleep 4

cd backend && node src/index.js </dev/null > backend-run.log 2>&1 & echo "backend pid $!"
sleep 16
curl -s --connect-timeout 4 --max-time 12 -X POST http://127.0.0.1:5000/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"admin@ems.com","password":"Admin@123"}'

cd frontend && node node_modules/vite/bin/vite.js --port 5173 --strictPort </dev/null > frontend-run.log 2>&1 & echo "frontend pid $!"
sleep 10
curl -s -o /dev/null -w "root HTTP %{http_code}\n" http://localhost:5173/
curl -s -o /dev/null -w "proxy HTTP %{http_code}\n" -X POST http://localhost:5173/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"admin@ems.com","password":"Admin@123"}'

./_not_required/cloudflared.exe tunnel --url http://localhost:5173 --loglevel info </dev/null > tunnel-run.log 2>&1 & echo "tunnel pid $!"
sleep 15
grep -iE "https://[a-z0-9-]+\.trycloudflare\.com" tunnel-run.log | grep -v "api.trycloudflare" | tail -1
grep -i "Registered tunnel connection" tunnel-run.log | tail -1
```

---

## Cleanup

```bat
taskkill //F //IM node.exe 2>/dev/null
taskkill //F //IM cloudflared.exe 2>/dev/null
del /Q quick-tunnel.json qt-creds.json qt-hostname.txt 2>nul
```

---

### Remaining limitations
- Quick-tunnel URLs are **random per restart** — rerun step 3 and copy the new URL; it is
  valid while the tunnel window stays open.
- The laptop must stay awake and online — it is the host.
- Data is stored in `backend/data/ems/mongodb` and persists across backend restarts.
  Delete that folder only when you deliberately want a fresh demo database.
