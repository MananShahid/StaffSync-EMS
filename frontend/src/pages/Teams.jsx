import { useEffect, useMemo, useState } from "react";
import { Users, Plus, Trash2, X } from "lucide-react";
import api, { fetchAllEmployees } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Avatar, Spinner, EmptyState, Modal } from "../components/ui.jsx";

const CREATOR_ROLES = ["manager", "admin", "hr"];

export default function Teams() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();

  const [teams, setTeams] = useState([]);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [people, setPeople] = useState([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [form, setForm] = useState({ name: "", description: "", memberIds: [], leadId: "" });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const canCreate = CREATOR_ROLES.includes(user?.role);

  const load = async (silent = false, isAlive) => {
    if (!silent) setLoading(true);
    try {
      const [t, p] = await Promise.all([api.get("/api/teams"), fetchAllEmployees(isAlive)]);
      if (isAlive && !isAlive()) return;
      setTeams(t.teams || []);
      setMe(t.me || null);
      setPeople(p || []);
    } catch (e) {
      if (!isAlive || isAlive()) toastError(toast, e);
    } finally {
      if (!isAlive || isAlive()) setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    load(false, () => alive);
    return () => { alive = false; };
  }, []);
  // Keep team rosters and the member picker in step with employee edits.
  useEffect(() => {
    if (employeeRevision === 0) return undefined;
    let alive = true;
    load(true, () => alive);
    return () => { alive = false; };
  }, [employeeRevision]);

  const isLead = (t) => me && String(t.lead?._id) === String(me);
  const canManage = (t) => isLead(t) || ["admin", "hr"].includes(user?.role);

  const toggleMember = (id) =>
    setForm((f) => ({
      ...f,
      memberIds: f.memberIds.includes(id)
        ? f.memberIds.filter((m) => m !== id)
        : [...f.memberIds, id],
    }));

  const openCreate = () => {
    setCreateError("");
    setForm({ name: "", description: "", memberIds: [], leadId: "" });
    setCreating(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setCreateError("");
    if (!form.name.trim()) return setCreateError("Team name is required");
    // An admin account has no employee profile and cannot lead a team, so the
    // admin names the employee who will lead it.
    if (!me && !form.leadId) return setCreateError("Select the employee who will lead the team");
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        memberIds: form.memberIds,
      };
      if (!me) payload.leadId = form.leadId;
      const d = await api.post("/api/teams", payload);
      toast(d.message);
      setCreating(false);
      setForm({ name: "", description: "", memberIds: [], leadId: "" });
      await load();
    } catch (err) {
      // Keep the form open and show the server's reason in the modal.
      setCreateError(err.message || "Could not create the team");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (team, memberId) => {
    try {
      const members = team.members
        .filter((m) => String(m._id) !== String(memberId))
        .map((m) => m._id);
      const d = await api.put(`/api/teams/${team._id}`, { memberIds: members });
      toast(d.message);
      await load();
    } catch (e) {
      toastError(toast, e);
    }
  };

  const addMembers = async (team, ids) => {
    if (!ids.length) return;
    try {
      const members = [...new Set([...team.members.map((m) => m._id), ...ids])];
      const d = await api.put(`/api/teams/${team._id}`, { memberIds: members });
      toast(d.message);
      await load();
    } catch (e) {
      toastError(toast, e);
    }
  };

  const removeTeam = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      const d = await api.del(`/api/teams/${confirmDelete._id}`);
      toast(d.message);
      setConfirmDelete(null);
      await load();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusy(false);
    }
  };

  // People not already in the team — used by the add-member picker.
  const availableFor = (team) =>
    people.filter((p) => !team.members.some((m) => String(m._id) === String(p._id)));

  const heading = useMemo(
    () => (canCreate ? "Create a team, add members and keep your groups organized" : "Teams you belong to"),
    [canCreate]
  );

  if (loading) return <div className="page"><Spinner /></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Teams</div>
          <div className="page-desc">{heading}</div>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> New team
          </button>
        )}
      </div>

      {teams.length === 0 ? (
        <EmptyState
          icon={Users}
          title={canCreate ? "No teams yet" : "You're not part of any team"}
          hint={canCreate ? "Create your first team with the button above" : "Your manager can add you to a team"}
        />
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {teams.map((t) => (
            <div className="card" key={t._id} style={{ padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                <div>
                  <h3 className="card-title" style={{ marginBottom: 2 }}>
                    <Users size={16} /> {t.name}
                    {isLead(t) && <span className="badge badge-primary" style={{ marginLeft: 8 }}>You lead</span>}
                  </h3>
                  {t.description && <p className="muted small" style={{ margin: 0 }}>{t.description}</p>}
                  <div className="small muted" style={{ marginTop: 4 }}>
                    Lead: <b>{t.lead?.fullName}</b> ({t.lead?.employeeCode}) • {t.members.length} member{t.members.length === 1 ? "" : "s"}
                  </div>
                </div>
                {canManage(t) && (
                  <button className="btn btn-sm btn-danger btn-outline" onClick={() => setConfirmDelete(t)} title="Delete team">
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </div>

              <div className="chip-row" style={{ marginTop: 12 }}>
                {t.members.map((m) => (
                  <span className="chip" key={m._id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Avatar person={m} size={20} fontSize={9} className="avatar-sm" />
                    {m.fullName}
                    {String(m._id) === String(t.lead?._id) && <b style={{ color: "var(--primary)" }}>• lead</b>}
                    {canManage(t) && String(m._id) !== String(t.lead?._id) && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 18, height: 18, minHeight: 18 }}
                        onClick={() => removeMember(t, m._id)}
                        title={`Remove ${m.fullName}`}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {canManage(t) && availableFor(t).length > 0 && (
                <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <select
                    className="input"
                    style={{ width: 240 }}
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        addMembers(t, [e.target.value]);
                        e.target.value = "";
                      }
                    }}
                  >
                    <option value="">Add a member…</option>
                    {availableFor(t).map((p) => (
                      <option key={p._id} value={p._id}>{p.fullName} ({p.employeeCode})</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {creating && (
        <Modal
          title="Create a new team"
          onClose={() => { setCreating(false); setCreateError(""); }}
          size="medium"
        >
          <form onSubmit={submit}>
            {createError && (
              <div className="alert alert-warn" role="alert">{createError}</div>
            )}
            <div className="field">
              <label className="label">Team name *</label>
              <input
                className="input"
                required
                maxLength={80}
                placeholder="e.g. Payments Squad"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="field">
              <label className="label">Description (optional)</label>
              <textarea
                className="textarea"
                rows={2}
                maxLength={400}
                placeholder="What this team is responsible for"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            {!me && (
              <div className="field">
                <label className="label">Team lead *</label>
                <select
                  className="select"
                  value={form.leadId}
                  onChange={(e) => setForm((f) => ({ ...f, leadId: e.target.value }))}
                  required
                >
                  <option value="">Select an employee…</option>
                  {people.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.fullName} ({p.employeeCode})
                    </option>
                  ))}
                </select>
                <p className="small muted" style={{ margin: "6px 0 0" }}>
                  Your admin account is not an employee. The person you pick leads the team.
                </p>
              </div>
            )}
            <div className="field">
              <label className="label">Members</label>
              <p className="small muted" style={{ margin: "0 0 8px" }}>
                {me
                  ? "You are the team lead and are added automatically. Pick everyone else below."
                  : "The team lead is added automatically. Pick everyone else below."}
              </p>
              <div className="member-picker">
                {people
                  .filter((p) => String(p._id) !== String(me))
                  .map((p) => (
                    <label
                      key={p._id}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 8px", borderRadius: 8, cursor: "pointer" }}
                    >
                      <input
                        type="checkbox"
                        checked={form.memberIds.includes(p._id)}
                        onChange={() => toggleMember(p._id)}
                      />
                      <Avatar person={p} size={28} fontSize={11} className="avatar-sm" />
                      <span style={{ flex: 1 }}>
                        <b style={{ fontSize: 13.5 }}>{p.fullName}</b>
                        <span className="small muted"> • {p.designation || p.department}</span>
                      </span>
                    </label>
                  ))}
              </div>
            </div>
            <button
              className="btn btn-primary btn-block"
              disabled={busy || !form.name.trim() || (!me && !form.leadId)}
            >
              {busy ? "Creating…" : "Create team"}
            </button>
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="Delete team" onClose={() => setConfirmDelete(null)} size="small">
          <p className="small muted mb-2">
            Delete <b>{confirmDelete.name}</b>? Members keep their profiles — only the team grouping is removed.
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button className="btn btn-outline" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={removeTeam} disabled={busy}>
              {busy ? "Deleting…" : "Delete team"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
