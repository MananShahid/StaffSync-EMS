import jwt from "jsonwebtoken";
import User from "../models/User.js";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { sendEmail } from "../utils/helpers.js";
import { logAudit } from "../utils/helpers.js";
import { authCookieName, jwtSecret } from "../config/auth.js";
import { validatePassword } from "../utils/password.js";

const uploadsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

// Remove the previous local avatar when a new one replaces it. Cloudinary or
// other remote URLs are left alone.
function removeAvatarFile(url) {
  if (!url?.startsWith("/uploads/")) return;
  fs.unlink(path.join(uploadsDir, path.basename(url)), () => {});
}

// Just the identity, the session version and this device's session id: the
// role is always read from the database, so a stale claim in the cookie could
// never be trusted anyway.
const signToken = (user, sid) =>
  jwt.sign({ id: user._id, tv: user.tokenVersion || 0, sid }, jwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

// One entry per signed-in browser. Tokens last days, so keeping sessions for a
// month is enough; the cap stops an account used on many browsers from growing
// the list without bound.
const SESSION_RETENTION_MS = 30 * 24 * 3600 * 1000;
const SESSION_LIMIT = 20;

const startSession = (user) => {
  const sid = crypto.randomUUID();
  const cutoff = Date.now() - SESSION_RETENTION_MS;
  user.sessions = [
    ...(user.sessions || []).filter((session) => new Date(session.createdAt).getTime() > cutoff),
    { sid, createdAt: new Date() },
  ].slice(-SESSION_LIMIT);
  return sid;
};

// Same-site deployments (Express serving the built frontend, or the Vite
// proxy) do not need a cross-site cookie, and `lax` is what makes CSRF
// impractical. Only a split-origin deployment with CLIENT_URL set needs
// `none`; COOKIE_SAMESITE overrides it explicitly.
const cookieOptions = {
  httpOnly: true,
  sameSite:
    process.env.COOKIE_SAMESITE ||
    (process.env.NODE_ENV === "production" && process.env.CLIENT_URL ? "none" : "lax"),
  secure: process.env.NODE_ENV === "production",
  maxAge: 7 * 24 * 3600 * 1000,
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: "Email and password are required" });

    const user = await User.findOne({ email: email.toLowerCase() }).populate("employee");
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: "Invalid email or password" });
    if (!user.isActive) return res.status(403).json({ message: "Your account has been disabled. Contact HR or Admin." });

    user.lastLoginAt = new Date();
    // A fresh session id per sign-in is what makes logging out on this device
    // leave every other device signed in.
    const sid = startSession(user);
    await user.save();

    const token = signToken(user, sid);
    res.cookie(authCookieName(), token, cookieOptions);
    await logAudit(req, "auth.login", user.email);

    res.json({
      message: `Welcome back, ${user.name}!`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isSuperAdmin: !!user.isSuperAdmin,
        avatarUrl: user.avatarUrl,
        employee: user.employee || null,
        tourCompleted: !!user.tourCompleted,
        mustChangePassword: !!user.mustChangePassword,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const logout = async (req, res) => {
  // Remove only this device's session. Other browsers stay signed in because
  // their tokens carry a different sid and the version stamp is unchanged.
  if (req.sessionId) {
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { sessions: { sid: req.sessionId } } }
    );
  }
  // maxAge cannot travel with clearCookie; the matching flags are enough.
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie(authCookieName(), clearOptions);
  res.json({ message: "Logged out" });
};

export const me = async (req, res) => {
  const user = await User.findById(req.user._id).select("-passwordHash").populate("employee");
  res.json({ user });
};

// PUT /api/auth/profile (admin) — the executive account is not an employee
// record, so its name and sign-in email are edited directly on the User.
export const updateAdminProfile = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!name) return res.status(400).json({ message: "Name is required" });
    if (name.length > 80) return res.status(400).json({ message: "Name must be 80 characters or fewer" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ message: "Enter a valid email address" });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "Account not found" });
    if (user.role !== "admin")
      return res.status(403).json({ message: "Only the administrator account can be edited here" });

    if (email !== user.email) {
      const duplicate = await User.findOne({ email, _id: { $ne: user._id } });
      if (duplicate)
        return res.status(409).json({ message: "This email is already used by another account" });
    }

    const previousEmail = user.email;
    user.name = name;
    user.email = email;
    await user.save();

    await logAudit(
      req,
      "admin.profileUpdated",
      user.email,
      previousEmail !== email ? `Email changed from ${previousEmail}` : "Name updated"
    );

    const safe = user.toObject();
    delete safe.passwordHash;
    res.json({ message: "Profile updated", user: safe });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: String(email || "").toLowerCase() });

    // Always respond the same way (no account enumeration)
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      user.resetPasswordToken = crypto.createHash("sha256").update(token).digest("hex");
      user.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
      await user.save();

      const base = (process.env.CLIENT_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
      const resetUrl = `${base}/reset-password?token=${token}`;
      await sendEmail(
        "announcement",
        user.email,
        { fullName: user.name },
        {
          title: "Reset your StaffSync password",
          body: `Click the link below to reset your password (valid for 15 minutes):<br/><br/>
                 <a href="${resetUrl}">${resetUrl}</a><br/><br/>
                 If you didn't request this, you can safely ignore this email.`,
        }
      );
    }
    res.json({ message: "If that email exists, a reset link has been sent." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ message: "Token and new password are required" });
    const policyError = validatePassword(password);
    if (policyError) return res.status(400).json({ message: policyError });

    const hashed = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({ resetPasswordToken: hashed, resetPasswordExpires: { $gt: Date.now() } });
    if (!user) return res.status(400).json({ message: "Reset link is invalid or has expired" });

    user.passwordHash = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    // The owner chose this password themselves, so any temporary-password gate
    // is satisfied. The link may be opened on any device, so every existing
    // session ends and the user signs in again with the new password.
    user.mustChangePassword = false;
    user.endSessions();
    await user.save();
    await logAudit(req, "auth.passwordReset", user.email);

    res.json({ message: "Password updated. All devices have been signed out — log in with your new password." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/auth/avatar — profile picture for any signed-in account, including
// the admin account (which deliberately has no employee record).
export const uploadAvatar = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });
    const user = await User.findById(req.user._id);
    if (!user) {
      removeAvatarFile(`/uploads/${req.file.filename}`);
      return res.status(404).json({ message: "Account not found" });
    }

    const previous = user.avatarUrl;
    user.avatarUrl = `/uploads/${req.file.filename}`;
    await user.save();
    removeAvatarFile(previous);

    await logAudit(req, "user.avatarUpdated", user.email);
    const safe = user.toObject();
    delete safe.passwordHash;
    res.json({ message: "Profile picture updated", user: safe });
  } catch (err) {
    if (req.file) removeAvatarFile(`/uploads/${req.file.filename}`);
    res.status(500).json({ message: err.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ message: "Current and new password are required" });
    const user = await User.findById(req.user._id);
    if (!(await user.comparePassword(currentPassword)))
      return res.status(400).json({ message: "Current password is incorrect" });
    const policyError = validatePassword(newPassword);
    if (policyError) return res.status(400).json({ message: policyError });

    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    // Other devices are signed out; this one gets a fresh session id and cookie
    // so the user is not thrown out of the session they just changed it in.
    user.endSessions();
    const sid = startSession(user);
    await user.save();

    res.cookie(authCookieName(), signToken(user, sid), cookieOptions);
    res.json({ message: "Password changed. Other devices have been signed out." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/auth/tour-complete — records that the welcome tour was finished or
// dismissed, so a new hire only ever sees it once (survives reloads/devices).
export const completeTour = async (req, res) => {
  try {
    if (!req.user.tourCompleted) {
      req.user.tourCompleted = true;
      await req.user.save();
    }
    res.json({ message: "Welcome tour completed", tourCompleted: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
