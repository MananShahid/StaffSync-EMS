import jwt from "jsonwebtoken";
import { Server } from "socket.io";

import User from "./models/User.js";
import { authCookieName } from "./config/auth.js";

// Real-time layer used by the proposal: one Socket.io server on the same HTTP
// server as the REST API, authenticated by the same httpOnly session cookie.
// Notifications and chat messages are pushed to a per-user room, so the
// browser never has to poll to see them.
let io = null;

const userRoom = (id) => `user:${id}`;

const cookieValue = (header, name) => {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
};

export const initRealtime = (server) => {
  io = new Server(server, {
    cors: { origin: true, credentials: true },
  });

  // Same checks as the `protect` middleware: valid token, active account, same
  // token version and per-device session, and no temporary-password gate.
  io.use(async (socket, next) => {
    try {
      const token = cookieValue(socket.handshake.headers.cookie, authCookieName());
      if (!token) return next(new Error("Not authenticated"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select(
        "_id isActive tokenVersion sessions mustChangePassword"
      );
      if (!user || !user.isActive) return next(new Error("Not authenticated"));
      if (user.mustChangePassword) return next(new Error("Password change required"));
      if ((decoded.tv || 0) !== (user.tokenVersion || 0)) return next(new Error("Session ended"));

      const sid = decoded.sid || null;
      if (sid && !(user.sessions || []).some((session) => session.sid === sid)) {
        return next(new Error("Session ended"));
      }

      socket.userId = String(user._id);
      next();
    } catch {
      next(new Error("Not authenticated"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(userRoom(socket.userId));
  });

  return io;
};

export const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return;
  io.to(userRoom(String(userId))).emit(event, payload);
};

export const emitToUsers = (userIds, event, payload) => {
  for (const id of new Set((userIds || []).filter(Boolean).map(String))) {
    emitToUser(id, event, payload);
  }
};

// A direct conversation id is the two participant ids sorted and joined (see
// chatController.dmId), so it also tells us who should receive the push.
export const emitChatMessage = (conversationId, message) => {
  if (!io) return;
  if (conversationId === "general") {
    io.emit("chat:message", { conversationId, message });
    return;
  }
  emitToUsers(String(conversationId).split("__"), "chat:message", { conversationId, message });
};
