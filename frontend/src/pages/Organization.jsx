import { useEffect, useState } from "react";
import { Building2, Briefcase, Plus, Pencil, Trash2, Users, AlertTriangle, UserCog } from "lucide-react";
import api, { fetchAllEmployees } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Modal, Spinner, EmptyState } from "../components/ui.jsx";

const EMPTY_DEPT = { name: "", description: "", minimumCoverage: 60, isActive: true };
const EMPTY_DESIG = { title: "", department: "", isActive: true };

export default function Organization() {
  const { toast, employeeRevision } = useData();
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [managers, setManagers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [unassigned, setUnassigned] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [deptModal, setDeptModal] = useState(null); // { ...form, _id? }
  const [desigModal, setDesigModal] = useState(null);
  // Admin assigns any employee, of any department, to a manager. The saved list
  // is Employee.reportingManager — the same line approvals and the chart use.
  const [assignModal, setAssignModal] = useState(null); // { manager, selected, search, dept }

  const load = async (isAlive) => {
    setLoading(true);
    try {
      const [d, g, m, e] = await Promise.all([
        api.get("/api/departments"),
        api.get("/api/designations"),
        api.get("/api/organization/managers"),
        fetchAllEmployees(),
      ]);
      if (isAlive && !isAlive()) return;
      setDepartments(d.departments || []);
      setUnassigned(d.unassigned || []);
      setDesignations(g.designations || []);
      setManagers(m.managers || []);
      setEmployees(e || []);
    } catch (e) {
      if (!isAlive || isAlive()) toastError(toast, e);
    } finally {
      if (!isAlive || isAlive()) setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    load(() => alive);
    return () => { alive = false; };
  }, [employeeRevision]);

  const saveDept = async (e) => {
    e.preventDefault();
    if (!deptModal?.name?.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: deptModal.name.trim(),
        description: deptModal.description || "",
        // A cleared field is null here, not 60: the server keeps the old value.
        minimumCoverage: deptModal.minimumCoverage === "" || deptModal.minimumCoverage == null ? null : Number(deptModal.minimumCoverage),
        isActive: deptModal.isActive !== false,
      };
      const res = deptModal._id
        ? await api.put(`/api/departments/${deptModal._id}`, payload)
        : await api.post("/api/departments", payload);
      toast(res.message);
      setDeptModal(null);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const removeDept = async (dept) => {
    if (!confirm(`Delete the "${dept.name}" department?`)) return;
    try {
      const res = await api.del(`/api/departments/${dept._id}`);
      toast(res.message);
      load();
    } catch (err) {
      toastError(toast, err);
    }
  };

  const saveDesig = async (e) => {
    e.preventDefault();
    if (!desigModal?.title?.trim() || !desigModal?.department) return;
    setBusy(true);
    try {
      const payload = {
        title: desigModal.title.trim(),
        department: desigModal.department,
        isActive: desigModal.isActive !== false,
      };
      const res = desigModal._id
        ? await api.put(`/api/designations/${desigModal._id}`, payload)
        : await api.post("/api/designations", payload);
      toast(res.message);
      setDesigModal(null);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const removeDesig = async (desig) => {
    if (!confirm(`Delete the "${desig.title}" designation?`)) return;
    try {
      const res = await api.del(`/api/designations/${desig._id}`);
      toast(res.message);
      load();
    } catch (err) {
      toastError(toast, err);
    }
  };

  const reportsFor = (managerId) =>
    employees.filter((emp) => String(emp.reportingManager?._id) === String(managerId));

  const unassignedEmployees = employees.filter((emp) => !emp.reportingManager?._id);

  const openAssign = (manager) => {
    setAssignModal({
      manager,
      selected: reportsFor(manager._id).map((emp) => emp._id),
      search: "",
      dept: "",
    });
  };

  const toggleAssign = (id) =>
    setAssignModal((prev) => ({
      ...prev,
      selected: prev.selected.includes(id)
        ? prev.selected.filter((x) => x !== id)
        : [...prev.selected, id],
    }));

  const saveAssign = async (e) => {
    e.preventDefault();
    if (!assignModal) return;
    setBusy(true);
    try {
      // Replaces the manager's direct-report list; unticked employees are left
      // unassigned. The API enforces the manager role and reporting cycles.
      const res = await api.put(`/api/employees/${assignModal.manager._id}`, {
        reportIds: assignModal.selected,
      });
      toast(res.message);
      setAssignModal(null);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const assignCandidates = employees.filter((emp) => {
    if (emp._id === assignModal?.manager?._id) return false;
    if (assignModal?.dept && emp.department !== assignModal.dept) return false;
    const q = (assignModal?.search || "").trim().toLowerCase();
    if (!q) return true;
    return [emp.fullName, emp.employeeCode, emp.department, emp.designation]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(q));
  });

  if (loading) return <div className="spinner-wrap"><Spinner /></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Organization structure</div>
          <div className="page-desc">
            Departments, job titles, and which employees report to each manager
          </div>
        </div>
      </div>

      {unassigned.length > 0 && (
        <div className="card" style={{ borderColor: "#fde68a", background: "#fffbeb", marginBottom: 16 }}>
          <div className="flex" style={{ gap: 8 }}>
            <AlertTriangle size={16} style={{ color: "#b45309", flexShrink: 0 }} />
            <div className="small" style={{ color: "#92400e" }}>
              Employees reference departments that are not in the master list:{" "}
              {unassigned.map((u) => `${u.department || "(blank)"} (${u.count})`).join(", ")}. Create or
              rename the department to manage them here.
            </div>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 0, marginBottom: 22 }}>
        <div className="flex-between" style={{ padding: "16px 20px" }}>
          <h3 className="card-title" style={{ margin: 0 }}><UserCog size={17} /> Manager assignments</h3>
          <span className="small muted">
            {employees.length} employees · {unassignedEmployees.length} not assigned
          </span>
        </div>
        <div className="table-wrap" style={{ border: "none" }}>
          <table>
            <thead>
              <tr><th>Manager</th><th>Department</th><th>Assigned</th><th>Team</th><th /></tr>
            </thead>
            <tbody>
              {managers.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState icon={UserCog} title="No manager accounts yet" hint="Give an employee the manager role first" />
                  </td>
                </tr>
              ) : managers.map((m) => {
                const reports = reportsFor(m._id);
                return (
                  <tr key={m._id}>
                    <td>
                      <b>{m.fullName}</b>
                      <div className="small muted">{m.employeeCode}</div>
                    </td>
                    <td>{m.department || <span className="muted">—</span>}</td>
                    <td>
                      <span className="badge badge-primary"><Users size={11} /> {reports.length}</span>
                    </td>
                    <td className="small">
                      {reports.length
                        ? reports.map((r) => `${r.fullName} (${r.department})`).join(", ")
                        : <span className="muted">Nobody assigned</span>}
                    </td>
                    <td>
                      <div className="flex" style={{ justifyContent: "flex-end" }}>
                        <button className="btn btn-sm btn-outline" onClick={() => openAssign(m)}>
                          Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="small muted" style={{ padding: "12px 20px", borderTop: "1px solid var(--border)" }}>
          Assign any employee from any department — a manager's team is not tied to a department.
        </div>
      </div>

      <div className="card" style={{ padding: 0, marginBottom: 22 }}>
        <div className="flex-between" style={{ padding: "16px 20px" }}>
          <h3 className="card-title" style={{ margin: 0 }}><Building2 size={17} /> Departments</h3>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setDeptModal({ ...EMPTY_DEPT })}
          >
            <Plus size={14} /> Add department
          </button>
        </div>
        <div className="table-wrap" style={{ border: "none" }}>
          <table>
            <thead>
              <tr><th>Department</th><th>Employees</th><th>Coverage floor</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {departments.length === 0 ? (
                <tr><td colSpan={5}><EmptyState icon={Building2} title="No departments yet" hint="Add the first department above" /></td></tr>
              ) : departments.map((d) => (
                <tr key={d._id}>
                  <td>
                    <b>{d.name}</b>
                    {d.description && <div className="small muted">{d.description}</div>}
                  </td>
                  <td><span className="badge badge-primary"><Users size={11} /> {d.employeeCount}</span></td>
                  <td className="small">{d.minimumCoverage ?? 60}%</td>
                  <td>
                    <span className={`badge ${d.isActive ? "badge-success" : "badge-muted"}`}>
                      {d.isActive ? "active" : "inactive"}
                    </span>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                      <button
                        className="btn btn-sm btn-outline"
                        onClick={() => setDeptModal({
                          _id: d._id,
                          name: d.name,
                          description: d.description || "",
                          minimumCoverage: d.minimumCoverage ?? 60,
                          isActive: d.isActive,
                        })}
                      >
                        <Pencil size={13} />
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => removeDept(d)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="flex-between" style={{ padding: "16px 20px" }}>
          <h3 className="card-title" style={{ margin: 0 }}><Briefcase size={17} /> Designations</h3>
          <button className="btn btn-primary btn-sm" onClick={() => setDesigModal({ ...EMPTY_DESIG })}>
            <Plus size={14} /> Add designation
          </button>
        </div>
        <div className="table-wrap" style={{ border: "none" }}>
          <table>
            <thead><tr><th>Job title</th><th>Department</th><th>Employees</th><th>Status</th><th /></tr></thead>
            <tbody>
              {designations.length === 0 ? (
                <tr><td colSpan={5}><EmptyState icon={Briefcase} title="No designations yet" hint="Add the first job title above" /></td></tr>
              ) : designations.map((g) => (
                <tr key={g._id}>
                  <td><b>{g.title}</b></td>
                  <td>{g.department || <span className="muted">Unassigned</span>}</td>
                  <td><span className="badge badge-primary"><Users size={11} /> {g.employeeCount}</span></td>
                  <td>
                    <span className={`badge ${g.isActive ? "badge-success" : "badge-muted"}`}>
                      {g.isActive ? "active" : "inactive"}
                    </span>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                      <button
                        className="btn btn-sm btn-outline"
                        onClick={() => setDesigModal({
                          _id: g._id,
                          title: g.title,
                          department: g.department || "",
                          isActive: g.isActive,
                        })}
                      >
                        <Pencil size={13} />
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => removeDesig(g)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {deptModal && (
        <Modal
          title={deptModal._id ? "Edit department" : "Add department"}
          onClose={() => setDeptModal(null)}
        >
          <form onSubmit={saveDept}>
            <div className="field">
              <label className="label">Department name *</label>
              <input
                className="input"
                required
                value={deptModal.name}
                onChange={(e) => setDeptModal({ ...deptModal, name: e.target.value })}
                placeholder="e.g. Engineering"
              />
              <span className="small muted">Renaming updates every employee in this department</span>
            </div>
            <div className="field">
              <label className="label">Description</label>
              <input
                className="input"
                value={deptModal.description}
                onChange={(e) => setDeptModal({ ...deptModal, description: e.target.value })}
                placeholder="What this department owns"
              />
            </div>
            <div className="field">
              <label className="label">Minimum coverage (%)</label>
              <input
                className="input"
                type="number"
                min="0"
                max="100"
                value={deptModal.minimumCoverage ?? 60}
                onChange={(e) => setDeptModal({ ...deptModal, minimumCoverage: e.target.value })}
              />
              <span className="small muted">
                The coverage planner flags working days below this share of the department
              </span>
            </div>
            <label className="flex small" style={{ gap: 8, marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={deptModal.isActive !== false}
                onChange={(e) => setDeptModal({ ...deptModal, isActive: e.target.checked })}
              />
              Active (available when assigning employees)
            </label>
            <button className="btn btn-primary btn-block" disabled={busy || !deptModal.name.trim()}>
              {busy ? "Saving…" : "Save department"}
            </button>
          </form>
        </Modal>
      )}

      {assignModal && (
        <Modal
          title={`Employees assigned to ${assignModal.manager.fullName}`}
          onClose={() => setAssignModal(null)}
          wide
        >
          <form onSubmit={saveAssign}>
            <p className="small muted" style={{ marginTop: 0 }}>
              Pick any employee from any department — ticking someone who reports to another manager
              moves them here. Saving replaces this manager's current list; unticked employees are
              left without a manager.
            </p>
            <div className="form-row">
              <div className="field">
                <label className="label">Search</label>
                <input
                  className="input"
                  value={assignModal.search}
                  onChange={(e) => setAssignModal((prev) => ({ ...prev, search: e.target.value }))}
                  placeholder="Name, code, designation…"
                />
              </div>
              <div className="field">
                <label className="label">Department</label>
                <select
                  className="select"
                  value={assignModal.dept}
                  onChange={(e) => setAssignModal((prev) => ({ ...prev, dept: e.target.value }))}
                >
                  <option value="">All departments</option>
                  {[...new Set(employees.map((emp) => emp.department).filter(Boolean))]
                    .sort()
                    .map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </div>
            </div>
            <div
              style={{
                maxHeight: 320,
                overflowY: "auto",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 6,
              }}
            >
              {assignCandidates.length === 0 ? (
                <div className="small muted" style={{ padding: 10 }}>No employees match this filter.</div>
              ) : (
                assignCandidates.map((emp) => {
                  const checked = assignModal.selected.includes(emp._id);
                  return (
                    <label
                      key={emp._id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 8px",
                        borderRadius: 8,
                        cursor: "pointer",
                        background: checked ? "var(--surface-alt, rgba(99,102,241,.07))" : "transparent",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAssign(emp._id)}
                        style={{ accentColor: "var(--primary)" }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{emp.fullName}</div>
                        <div className="small muted">
                          {emp.employeeCode} • {emp.designation} • {emp.department} • currently
                          reports to {emp.reportingManager?.fullName || "nobody"}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
            <div className="flex-between" style={{ marginTop: 12 }}>
              <span className="small muted">
                {assignModal.selected.length} employee{assignModal.selected.length === 1 ? "" : "s"} selected
              </span>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save assignments"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {desigModal && (
        <Modal
          title={desigModal._id ? "Edit designation" : "Add designation"}
          onClose={() => setDesigModal(null)}
        >
          <form onSubmit={saveDesig}>
            <div className="field">
              <label className="label">Job title *</label>
              <input
                className="input"
                required
                value={desigModal.title}
                onChange={(e) => setDesigModal({ ...desigModal, title: e.target.value })}
                placeholder="e.g. Senior Software Engineer"
              />
              <span className="small muted">Renaming updates every employee on this title</span>
            </div>
            <div className="field">
              <label className="label">Department *</label>
              <select
                className="select"
                required
                value={desigModal.department}
                onChange={(e) => setDesigModal({ ...desigModal, department: e.target.value })}
              >
                <option value="">Select department</option>
                {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
              </select>
              <span className="small muted">Only employee forms for this department will offer this title</span>
            </div>
            <label className="flex small" style={{ gap: 8, marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={desigModal.isActive !== false}
                onChange={(e) => setDesigModal({ ...desigModal, isActive: e.target.checked })}
              />
              Active
            </label>
            <button
              className="btn btn-primary btn-block"
              disabled={busy || !desigModal.title.trim() || !desigModal.department}
            >
              {busy ? "Saving…" : "Save designation"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
