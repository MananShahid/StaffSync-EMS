@echo off
REM ============================================================
REM  EMS - Start everything + public Cloudflare tunnel
REM  Double-click this file. Three windows will open:
REM    1. Backend  (port 5000, project-local MongoDB at backend\data\ems)
REM    2. Frontend (Vite dev server on port 5173)
REM    3. Tunnel   (prints a public https://*.trycloudflare.com URL)
REM  Share the URL with anyone - it works from any network while
REM  this laptop stays on and connected to the internet.
REM  Data persists in backend\data\ems\mongodb across restarts.
REM ============================================================

cd /d "%~dp0"

start "EMS backend" cmd /k "cd backend && node src/index.js"
timeout /t 15 /nobreak >nul
start "EMS frontend" cmd /k "cd frontend && node node_modules/vite/bin/vite.js --port 5173 --strictPort"
timeout /t 5 /nobreak >nul
start "EMS tunnel (copy the URL from here)" cmd /k "cloudflared.exe tunnel --url http://localhost:5173"

echo.
echo  All three started in separate windows.
echo  Copy the https://...trycloudflare.com URL from the tunnel window
echo  and open it on any device.
echo.
pause
