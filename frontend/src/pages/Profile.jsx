import { useEffect, useState } from "react";
import { KeyRound, UserX, Camera, Eye, FileText, Upload, Download } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, Modal } from "../components/ui.jsx";

export default function Profile() {
  const { user, setUser } = useAuth();
  const { toast, employeeRevision } = useData();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  // A 404 from /employees/me means this login is not an employee (an admin is a
  // system account), not that the page failed.
  const [notEmployee, setNotEmployee] = useState(false);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(""); // "" | "photo" | "cv"
  const [viewPhoto, setViewPhoto] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get("/api/employees/me")
      .then((d) => { if (alive) setEmployee(d.employee); })
      .catch((e) => {
        if (!alive) return;
        if (e.status === 404) setNotEmployee(true);
        setLoadError(e.message || "Could not load your employee record");
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [employeeRevision]);

  const changePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api.post("/api/auth/change-password", pw);
      toast(d.message);
      setPw({ currentPassword: "", newPassword: "" });
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  };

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
    setUploading("photo");
    const form = new FormData();
    form.append("photo", file);
    try {
      const d = await api.post("/api/employees/me/photo", form);
      setEmployee(d.employee);
      setUser((u) => (u ? { ...u, employee: d.employee } : u));
      toast(d.message);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setUploading("");
    }
  };

  const uploadCv = async (file) => {
    if (!file) return;
    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      toast("CV must be a PDF or Word document", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("CV must be 5 MB or smaller", "error");
      return;
    }
    setUploading("cv");
    const form = new FormData();
    form.append("cv", file);
    try {
      const d = await api.post("/api/employees/me/cv", form);
      setEmployee(d.employee);
      toast(d.message);
    } catch (e) {
      toastError(toast, e);
    } finally {
      setUploading("");
    }
  };

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;

  return (
    <div className="page">
      <div className="page-head"><div><div className="page-title">My Profile</div><div className="page-desc">Personal information and security</div></div></div>

      <div className="grid-2-even">
        {employee ? (
        <div className="card">
          <div className="flex profile-identity mb-2" style={{ gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, flexShrink: 0 }}>
              {employee.profilePhoto?.url ? (
                <img className="profile-photo" src={employee.profilePhoto.url} alt={employee.fullName} />
              ) : (
                <div className="avatar avatar-lg">{employee.fullName.split(" ").map((w) => w[0]).slice(0, 2).join("")}</div>
              )}
              <div className="flex profile-photo-actions" style={{ gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
                {employee.profilePhoto?.url && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewPhoto(true)}>
                    <Eye size={13} /> View photo
                  </button>
                )}
                <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
                  <Camera size={13} /> {uploading === "photo" ? "Uploading..." : employee.profilePhoto?.url ? "Change photo" : "Add photo"}
                  <input
                    type="file"
                    hidden
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading === "photo"}
                    onChange={(e) => { uploadPhoto(e.target.files?.[0]); e.target.value = ""; }}
                  />
                </label>
              </div>
            </div>
            <div className="profile-identity-body" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{employee.fullName}</div>
              <div className="muted small">{employee.designation} • {employee.department}</div>
              <div className="mt-1"><span className="badge badge-primary">{user.role}</span></div>
            </div>
          </div>

          <div className="profile-facts" style={{ display: "grid", gap: 10, fontSize: 13.5 }}>
            {[
              ["Employee code", employee.employeeCode],
              ["Email", user.email],
              ["Phone", employee.phone || "—"],
              ["Address", employee.address || "—"],
              ["Joining date", new Date(employee.joiningDate).toLocaleDateString()],
              ["Employment", employee.employmentType],
              ["Base salary", `${employee.baseSalary?.toLocaleString()} PKR`],
              ["Emergency contact", employee.emergencyContact?.name ? `${employee.emergencyContact.name} (${employee.emergencyContact.phone || "—"})` : "—"],
            ].map(([k, v]) => (
              <div className="flex-between" key={k} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                <span className="muted small">{k}</span><b>{v}</b>
              </div>
            ))}
          </div>
        </div>
        ) : (
          <div className="card">
            <EmptyState
              icon={UserX}
              title={notEmployee ? "This account is not an employee" : "No employee record linked"}
              hint={notEmployee
                ? "Admin accounts are system accounts. They have no employee profile, salary, attendance or payroll record, so there is nothing to show on this page."
                : loadError
                  ? `${loadError}. Your account works, but HR details are unavailable until an administrator links you to an employee record.`
                  : "Your account works, but HR details are unavailable until an administrator links you to an employee record."}
            />
          </div>
        )}

        <div>
          <div className="card">
            <h3 className="card-title"><KeyRound size={16} /> Change password</h3>
            <form onSubmit={changePassword}>
              <div className="field">
                <label className="label">Current password</label>
                <input className="input" type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
              </div>
              <div className="field">
                <label className="label">New password</label>
                <input className="input" type="password" required minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
              </div>
              <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Updating..." : "Update password"}</button>
            </form>
          </div>

          {employee && (
            <div className="card mt-2">
              <h3 className="card-title"><FileText size={16} /> CV / Résumé</h3>
              {employee.cv?.url ? (
                <div className="flex-between" style={{ gap: 12, alignItems: "center" }}>
                  <div className="small" style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {employee.cv.name || "My CV"}
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Uploaded {employee.cv.uploadedAt ? new Date(employee.cv.uploadedAt).toLocaleDateString() : "—"}
                    </div>
                  </div>
                  <a className="btn btn-ghost btn-sm" href={employee.cv.url} target="_blank" rel="noreferrer" style={{ whiteSpace: "nowrap" }}>
                    <Download size={13} /> Open
                  </a>
                </div>
              ) : (
                <div className="small muted">No CV uploaded yet.</div>
              )}
              <label className="btn btn-primary btn-block mt-2" style={{ cursor: "pointer" }}>
                <Upload size={14} /> {uploading === "cv" ? "Uploading..." : employee.cv?.url ? "Replace CV" : "Upload CV"}
                <input
                  type="file"
                  hidden
                  accept=".pdf,.doc,.docx"
                  disabled={uploading === "cv"}
                  onChange={(e) => { uploadCv(e.target.files?.[0]); e.target.value = ""; }}
                />
              </label>
              <div className="small muted mt-1">PDF or Word document · up to 5 MB</div>
            </div>
          )}

          {employee && (
            <div className="card mt-2">
              <h3 className="card-title">Documents & assets</h3>
              <b className="small">My documents</b>
              {employee.documents?.length ? employee.documents.map((d, i) => (
                <div key={i} className="small mt-1">📄 <a href={d.url} target="_blank" rel="noreferrer">{d.name}</a></div>
              )) : <div className="small muted mt-1">None uploaded</div>}
              <b className="small" style={{ display: "block", marginTop: 12 }}>Assets assigned to me</b>
              {employee.assignedAssets?.length ? employee.assignedAssets.map((a, i) => (
                <div key={i} className="small mt-1">💻 {a.name} {a.serial ? `(${a.serial})` : ""}</div>
              )) : <div className="small muted mt-1">None assigned</div>}
            </div>
          )}
        </div>
      </div>

      {viewPhoto && employee?.profilePhoto?.url && (
        <Modal title="Profile photo" onClose={() => setViewPhoto(false)} size="large">
          <div className="photo-view">
            <img src={employee.profilePhoto.url} alt={`${employee.fullName} profile photo`} />
          </div>
        </Modal>
      )}
    </div>
  );
}
