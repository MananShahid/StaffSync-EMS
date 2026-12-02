import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Overridable so a second checkout can run beside another app on the default
// ports. Defaults keep the documented :5000 setup untouched.
const API_TARGET = process.env.VITE_API_TARGET || "http://localhost:5000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Listen on every interface so the app can be opened on a phone/other
    // device on the same network (e.g. http://192.168.x.x:5173).
    host: true,
    // Allow LAN IPs and public tunnel hostnames (e.g. *.trycloudflare.com)
    // to reach the dev server.
    allowedHosts: true,
    proxy: {
      "/api": API_TARGET,
      "/uploads": API_TARGET,
      // Socket.io handshake + WebSocket upgrade for live chat/notifications.
      "/socket.io": {
        target: API_TARGET,
        ws: true,
      },
    },
  },
});
