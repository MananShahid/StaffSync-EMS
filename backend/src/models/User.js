import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "hr", "manager", "employee"], default: "employee" },
    // Exactly one administrator holds super-admin authority. A super admin can
    // create other admin accounts and transfer this flag; regular admins cannot
    // see or manage the administrator roster.
    isSuperAdmin: { type: Boolean, default: false },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    avatarUrl: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    // New hires see the welcome tour once; seeded/demo accounts skip it.
    tourCompleted: { type: Boolean, default: false },
    lastLoginAt: Date,
    // Stamped into every issued token. Bumping it invalidates every cookie
    // already handed out (password change/reset), without a session store.
    tokenVersion: { type: Number, default: 0 },
    // One entry per signed-in device. Each token carries its own sid, so signing
    // out removes only that device while the version stamp still allows a
    // password change to end all of them at once.
    sessions: [
      {
        _id: false,
        sid: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    // Set when an admin issues a temporary password: the account is held at the
    // change-password screen until its owner picks a real password.
    mustChangePassword: { type: Boolean, default: false },
    resetPasswordToken: String,
    resetPasswordExpires: Date,
  },
  { timestamps: true }
);

// Enforce a single super admin at the database level. The application also
// checks this, but the partial unique index protects against two true values.
userSchema.index(
  { isSuperAdmin: 1 },
  { unique: true, partialFilterExpression: { isSuperAdmin: true } }
);

// Hash password before save if modified
userSchema.pre("save", async function (next) {
  if (!this.isModified("passwordHash")) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 10);
  next();
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

// Ends every session already handed out: each token carries the version it was
// issued with, so bumping it makes those cookies fail the check in `protect`.
// Save the document afterwards.
userSchema.methods.endSessions = function () {
  this.tokenVersion = (this.tokenVersion || 0) + 1;
  // Every per-device session is invalid as well; a caller that wants to keep
  // the current device signed in pushes a fresh session afterwards.
  this.sessions = [];
  return this;
};

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;
