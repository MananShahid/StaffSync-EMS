import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { authCookieName } from "../config/auth.js";

// The only routes an account with a temporary password may reach: who am I,
// set the new password, or sign out instead.
const PASSWORD_CHANGE_ONLY = ["/auth/me", "/auth/change-password", "/auth/logout"];

// Verifies the JWT cookie (or Authorization header) and attaches req.user
export const protect = async (req, res, next) => {
  try {
    const token =
      req.cookies?.[authCookieName()] ||
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7)
        : null);

    if (!token) return res.status(401).json({ message: "Not authenticated" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-passwordHash");
    if (!user || !user.isActive) return res.status(401).json({ message: "Account not found or disabled. Contact HR or Admin." });

    // Token version is bumped whenever a password changes, which ends sessions
    // opened with the old password. Tokens issued before versioning (no tv)
    // count as 0, so existing logins keep working until then.
    if ((decoded.tv || 0) !== (user.tokenVersion || 0))
      return res.status(401).json({ message: "Your session has ended. Please sign in again." });

    // Per-device session: signing out removes only this sid. Tokens issued
    // before per-device sessions (no sid) remain valid until they expire and can
    // only be ended by changing the password.
    const sid = decoded.sid || null;
    if (sid && !(user.sessions || []).some((session) => session.sid === sid))
      return res.status(401).json({ message: "Your session has ended. Please sign in again." });
    req.sessionId = sid;

    req.user = user;

    // A temporary password gets an account only as far as setting a new one:
    // every other route refuses until then, so the gate cannot be skipped by
    // calling the API directly.
    if (user.mustChangePassword && !PASSWORD_CHANGE_ONLY.includes(req.path))
      return res.status(403).json({ message: "Set a new password before using the workspace" });

    next();
  } catch {
    return res.status(401).json({ message: "Session expired, please log in again" });
  }
};

// Role gate: requireRole("admin"), requireRole("manager","admin"), etc.
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: "Not authenticated" });
  const normalized = roles.map((r) => r.toLowerCase());
  if (!normalized.includes(req.user.role.toLowerCase())) {
    return res.status(403).json({ message: "You do not have permission to perform this action" });
  }
  next();
};

// Only the single super admin may create admins or transfer super-admin
// authority. Regular admins keep their staff-management permissions but cannot
// see or modify the administrator roster.
export const requireSuperAdmin = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: "Not authenticated" });
  if (req.user.role !== "admin" || !req.user.isSuperAdmin)
    return res.status(403).json({ message: "Only the super admin can manage administrator accounts" });
  next();
};
