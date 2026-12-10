import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound, ShieldCheck, Users, Building2, CalendarDays, Mail, Clock, Camera, Eye, Pencil, Crown } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, Modal, StatusBadge } from "../components/ui.jsx";

const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "—";

const fmtDateTime = (v) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const AUTHORITY = [
  "User accounts, roles and account status",
  "Departments, designations and organisation setup",
  "Payroll reports and company-wide oversight",
  "Recruitment pipeline and hiring decisions",
  "Working hours, weekend and leave policy",
  "Audit logs, email outbox and approval override",
];

// Admin accounts are not employee profiles: no employee code, salary, leave
// balance, CV or assets belong here. This is the executive/owner view.
export default function AdminProfile() {
  const { user, setUser } = useAuth();
  const { toast, employeeRevision } = useData();
  const [account, setAccount] = useState(null);
  const [stats, setStats] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [viewPhoto, setViewPhoto] = useState(false);
  const [editProfile, setEditProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: "", email: "" });
  const [profileBusy, setProfileBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.get("/api/auth/me").then((d) => d.user).catch(() => null),
      api.get("/api/admin/stats").catch(() => null),
      // Regular admins receive 403 here; the panel is only rendered for the
      // super admin, so a failed request is expected and stays silent.
      api.get("/api/admin/admins").then((d) => d.admins || []).catch(() => []),
    ])
      .then(([u, s, a]) => {
        if (!alive) return;
        setAccount(u);
        setStats(s);
        setAdmins(a || []);
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [employeeRevision]);

  const uploadPhoto = async (file) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Choose a JPG, PNG or WebP image", "error");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast("Profile picture must be 2 MB or smaller", "error");
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.append("photo", file);
    try {
      const d = await api.post("/api/auth/avatar", form);
      setAccount(d.user);
      setUser((u) => (u ? { ...u, avatarUrl: d.user?.avatarUrl } : u));
      toast(d.message);
    } catch (err) {
      toastError(toast, err);
    } finally {
      setUploading(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api.post("/api/auth/change-password", pw);
      toast(d.message);
      setPw({ currentPassword: "", newPassword: "" });
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const openProfileEditor = () => {
    const current = account || user;
    setProfileForm({ name: current?.name || "", email: current?.email || "" });
    setEditProfile(true);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileBusy(true);
    try {
      const d = await api.put("/api/auth/profile", {
        name: profileForm.name.trim(),
        email: profileForm.email.trim(),
      });
      setAccount(d.user);
      setUser((u) =>
        u ? { ...u, name: d.user.name, email: d.user.email, avatarUrl: d.user.avatarUrl } : u
      );
      setEditProfile(false);
      toast(d.message);
    } catch (err) {
      toastError(toast, err);
    } finally {
      setProfileBusy(false);
    }
  };

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;

  const me = account || user;
  const avatar = account?.avatarUrl;
  const isSuperAdmin = !!me?.isSuperAdmin;
  const otherAdmins = admins.filter((admin) => String(admin._id) !== String(me?._id));

  const overview = stats
    ? [
        ["Employees on record", stats.cards?.totalEmployees ?? "—"],
        ["Active user accounts", stats.cards?.activeUsers ?? "—"],
        ...(isSuperAdmin
          ? [
              ["Administrator accounts", admins.length],
              ["Other administrators", otherAdmins.length],
            ]
          : []),
        ["HR", stats.cards?.totalHr ?? "—"],
        ["Managers", stats.cards?.totalManagers ?? "—"],
        ["Departments", stats.deptAgg?.length ?? "—"],
        ["Pending leave approvals", stats.cards?.pendingLeaves ?? "—"],
        ["Payroll this month", `${(stats.cards?.payrollThisMonth || 0).toLocaleString()} PKR`],
      ]
    : [];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Executive Profile</div>
          <div className="page-desc">Your administrator account and organisation-wide authority</div>
        </div>
        <button className="btn btn-primary" onClick={openProfileEditor}>
          <Pencil size={15} /> Edit profile
        </button>
      </div>

      <div className="grid-2-even">
        <div>
          <div className="card">
            <div className="flex profile-identity mb-2" style={{ gap: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, flexShrink: 0 }}>
                {avatar ? (
                  <img className="profile-photo" src={avatar} alt={me.name} />
                ) : (
                  <div className="avatar avatar-lg">{initialsOf(me.name)}</div>
                )}
                <div className="flex profile-photo-actions" style={{ gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
                  {avatar && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewPhoto(true)}>
                      <Eye size={13} /> View photo
                    </button>
                  )}
                  <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
                    <Camera size={13} /> {uploading ? "Uploading..." : avatar ? "Change photo" : "Add photo"}
                    <input
                      type="file"
                      hidden
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={(e) => { uploadPhoto(e.target.files?.[0]); e.target.value = ""; }}
                    />
                  </label>
                </div>
              </div>
              <div className="profile-identity-body" style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{me.name}</div>
                <div className="muted small">
                  {isSuperAdmin ? "Super Administrator" : "System Administrator"} · Organisation-wide authority
                </div>
                <div className="chip-row mt-1">
                  <span className="badge badge-primary flex" style={{ gap: 5 }}>
                    {isSuperAdmin && <Crown size={12} />} {isSuperAdmin ? "Super admin" : "Admin"}
                  </span>
                  <span className="badge">Executive account</span>
                </div>
              </div>
            </div>

            <div className="profile-facts" style={{ display: "grid", gap: 10, fontSize: 13.5 }}>
              {[
                ["Work email", <span className="flex" style={{ gap: 6 }}><Mail size={13} /> {me.email}</span>],
                ["Account role", isSuperAdmin ? "Super administrator" : "Administrator"],
                ["Account status", account?.isActive === false ? "Disabled" : "Active"],
                ["Account created", fmtDate(account?.createdAt)],
                ["Last sign-in", fmtDateTime(account?.lastLoginAt)],
              ].map(([k, v]) => (
                <div className="flex-between" key={k} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                  <span className="muted small">{k}</span><b>{v}</b>
                </div>
              ))}
            </div>

            <div
              className="small muted mt-2"
              style={{
                borderLeft: "3px solid var(--primary)",
                background: "var(--primary-soft)",
                borderRadius: 8,
                padding: "10px 12px",
                lineHeight: 1.5,
              }}
            >
              This is an executive account, not an employee profile. Attendance, leave balances, salary,
              documents and assets belong to employee records and are managed elsewhere in the workspace.
            </div>
          </div>

          <div className="card mt-2">
            <h3 className="card-title"><ShieldCheck size={16} /> System authority</h3>
            <div style={{ display: "grid", gap: 9, fontSize: 13 }}>
              {AUTHORITY.map((item) => (
                <div className="flex" key={item} style={{ gap: 8, alignItems: "flex-start" }}>
                  <ShieldCheck size={14} style={{ color: "#12b76a", flexShrink: 0, marginTop: 2 }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <h3 className="card-title"><Building2 size={16} /> Organisation at a glance</h3>
            {overview.length ? (
              <div className="profile-facts" style={{ display: "grid", gap: 10, fontSize: 13.5 }}>
                {overview.map(([k, v]) => (
                  <div className="flex-between" key={k} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                    <span className="muted small">{k}</span><b>{v}</b>
                  </div>
                ))}
              </div>
            ) : (
              <div className="small muted">Organisation metrics are temporarily unavailable.</div>
            )}
            <div className="flex mt-2" style={{ gap: 14, color: "var(--muted)", fontSize: 12 }}>
              <span className="flex" style={{ gap: 5 }}><Users size={13} /> People</span>
              <span className="flex" style={{ gap: 5 }}><CalendarDays size={13} /> Approvals</span>
              <span className="flex" style={{ gap: 5 }}><Clock size={13} /> Live data</span>
            </div>
          </div>

          {isSuperAdmin && (
            <div className="card mt-2">
              <div className="flex-between" style={{ marginBottom: 10 }}>
                <h3 className="card-title" style={{ margin: 0 }}><Users size={16} /> Administrator team</h3>
                <span className="badge badge-primary">{admins.length}</span>
              </div>
              <div style={{ display: "grid", gap: 10 }}>
                {admins.map((admin) => {
                  const isMe = String(admin._id) === String(me?._id);
                  return (
                    <div
                      key={admin._id}
                      className="flex-between"
                      style={{ gap: 10, borderBottom: "1px solid var(--border)", paddingBottom: 9 }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="flex" style={{ gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <b>{admin.name}</b>
                          {isMe && <span className="small muted">(you)</span>}
                          {admin.isSuperAdmin ? (
                            <span className="badge badge-primary flex" style={{ gap: 4 }}>
                              <Crown size={11} /> Super admin
                            </span>
                          ) : (
                            <span className="badge badge-muted">Admin</span>
                          )}
                        </div>
                        <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {admin.email}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <StatusBadge status={admin.isActive === false ? "inactive" : "active"} />
                        <div className="small muted" style={{ marginTop: 4 }}>
                          {admin.lastLoginAt ? fmtDateTime(admin.lastLoginAt) : "Never signed in"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Link to="/app/admin/administrators" className="btn btn-outline btn-sm btn-block mt-2">
                Manage administrators
              </Link>
            </div>
          )}

          <div className="card mt-2">
            <h3 className="card-title"><KeyRound size={16} /> Account security</h3>
            <form onSubmit={changePassword}>
              <div className="field">
                <label className="label">Current password</label>
                <input
                  className="input"
                  type="password"
                  required
                  value={pw.currentPassword}
                  onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label">New password</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  value={pw.newPassword}
                  onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                />
              </div>
              <button className="btn btn-primary btn-block" disabled={busy}>
                {busy ? "Updating..." : "Update password"}
              </button>
            </form>
          </div>
        </div>
      </div>

      {editProfile && (
        <Modal title="Edit executive profile" onClose={() => setEditProfile(false)}>
          <form onSubmit={saveProfile}>
            <div className="field">
              <label className="label">Full name *</label>
              <input
                className="input"
                required
                maxLength={80}
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="label">Work email *</label>
              <input
                className="input"
                type="email"
                required
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              />
              <span className="small muted">This is also the email you use to sign in</span>
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setEditProfile(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={profileBusy || !profileForm.name.trim() || !profileForm.email.trim()}
              >
                {profileBusy ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {viewPhoto && avatar && (
        <Modal title="Profile photo" onClose={() => setViewPhoto(false)} size="large">
          <div className="photo-view">
            <img src={avatar} alt={`${me.name} profile photo`} />
          </div>
        </Modal>
      )}
    </div>
  );
}
