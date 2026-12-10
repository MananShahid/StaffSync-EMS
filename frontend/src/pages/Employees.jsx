import { useCallback, useEffect, useMemo, useState } from "react";
import { Users, Search, Plus, Pencil, Upload, Package, Power, Mail, Send, Copy, Briefcase, Coffee, AlertTriangle } from "lucide-react";
import api, { errorText } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { Avatar, Modal, Spinner, EmptyState, StatusBadge } from "../components/ui.jsx";

const EMPTY_FORM = {
  fullName: "", email: "", department: "", designation: "", baseSalary: "",
  joiningDate: "", phone: "", address: "", role: "employee", employmentType: "full-time",
  emergencyName: "", emergencyPhone: "", skills: "", reportIds: [],
};

const parseSkills = (value) =>
  [...new Set(String(value || "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 20);

// Shared by the create and edit forms so a manager's team can be chosen in one
// place. The checkbox list is deliberately scrollable for larger companies.
function ReportPicker({ people, selectedIds, onToggle }) {
  return (
    <div
      style={{
        maxHeight: 240,
        overflowY: "auto",
        border: "1px solid var(--border)",
        borderRadius: 10,
        padding: 6,
      }}
    >
      {people.length === 0 ? (
        <div className="small muted" style={{ padding: 10 }}>No employees available to assign.</div>
      ) : (
        people.map((person) => {
          const checked = selectedIds.includes(person._id);
          return (
            <label
              key={person._id}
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
                onChange={() => onToggle(person._id)}
                style={{ accentColor: "var(--primary)" }}
              />
              <Avatar person={person} size={30} fontSize={11} className="avatar-sm" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{person.fullName}</div>
                <div className="small muted">
                  {person.designation} • {person.department}
                  {person.status !== "active" ? ` • ${person.status}` : ""}
                  {person.reportingManager?.fullName ? ` • currently reports to ${person.reportingManager.fullName}` : ""}
                </div>
              </div>
            </label>
          );
        })
      )}
    </div>
  );
}

// Employees who still have an open task are "assigned"; everyone else is idle.
const WORK_TABS = [
  { key: "all", label: "All" },
  { key: "assigned", label: "Assigned work" },
  { key: "idle", label: "Idle" },
];

const TASK_STATUS_META = {
  todo: { label: "To do", cls: "badge-muted" },
  "in-progress": { label: "In progress", cls: "badge-info" },
  review: { label: "In review", cls: "badge-warning" },
  completed: { label: "Completed", cls: "badge-success" },
};

function WorkBadge({ w }) {
  if (!w) return <span className="badge badge-muted">—</span>;
  if (w.status === "assigned") {
    return (
      <span className="badge badge-success" title={`${w.active} active assignment${w.active === 1 ? "" : "s"}`}>
        <Briefcase size={11} /> Assigned · {w.active}
      </span>
    );
  }
  return (
    <span className="badge badge-muted" title="No open assignments">
      <Coffee size={11} /> Idle
    </span>
  );
}

export default function Employees() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();
  const isHr = ["admin", "hr"].includes(user.role);
  const canAnnounce = ["admin", "hr", "manager"].includes(user.role);
  const isManager = user.role === "manager";

  // HR manages employee/manager accounts only — never themselves, another HR
  // colleague, or an administrator. Admin keeps the full control it had.
  const canToggleStatus = (emp) => {
    if (!isHr) return false;
    const targetUserId = emp.user?._id || emp.user;
    if (String(targetUserId) === String(user._id)) return false;
    return !(user.role === "hr" && ["admin", "hr"].includes(emp.user?.role));
  };

  const [employees, setEmployees] = useState([]);
  const [reportOptions, setReportOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [busy, setBusy] = useState(false);
  const [workFilter, setWorkFilter] = useState("all");
  const [announce, setAnnounce] = useState(null);
  // Detail for the employee being viewed (fetched on demand from /work)
  const [work, setWork] = useState(null);
  // Credentials for the employee just created, so the admin can actually sign in as them
  const [createdCreds, setCreatedCreds] = useState(null);

  // Load with the current search and department. The server returns at most
  // 200 people in one reply; this loop keeps going to the last page.
  // A late reply from an old search must never overwrite a newer one.
  const loadEmployees = (isAlive) => {
    const all = [];
    let page = 1;
    const step = async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (dept) params.set("department", dept);
      params.set("page", String(page));
      params.set("limit", "200");
      const d = await api.get(`/api/employees?${params}`);
      if (!isAlive()) return null;
      all.push(...(d.employees || []));
      if (!d.pages || page >= d.pages) return all;
      page += 1;
      return step();
    };
    return step();
  };

  // After add, edit, or status change: refetch quietly, with the same guard.
  const reloadList = useCallback(() => {
    let alive = true;
    loadEmployees(() => alive)
      .then((all) => {
        if (!alive || !all) return;
        setEmployees(all);
        setReportOptions(all);
      })
      .catch((e) => { if (alive) toastError(toast, e); });
    return () => { alive = false; };
  }, [search, dept, toast]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadEmployees(() => alive)
      .then((all) => {
        if (!alive || !all) return;
        setEmployees(all);
        setReportOptions(all);
      })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [search, dept]);

  // New employees and reporting-manager edits from another session land here.
  useEffect(() => {
    if (employeeRevision === 0) return undefined;
    let alive = true;
    loadEmployees(() => alive)
      .then((all) => {
        if (!alive || !all) return;
        setEmployees(all);
        setReportOptions(all);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [employeeRevision]);

  // Departments and designations are admin-managed master data.
  useEffect(() => {
    api.get("/api/departments")
      .then((d) => setDepartments((d.departments || []).filter((x) => x.isActive)))
      .catch(() => {});
    api.get("/api/designations")
      .then((d) => setDesignations((d.designations || []).filter((x) => x.isActive)))
      .catch(() => {});
  }, []);

  // Load the viewed employee's current assignments so the modal can show them.
  useEffect(() => {
    if (!viewing) { setWork(null); return; }
    let alive = true;
    setWork({ loading: true });
    api.get(`/api/employees/${viewing._id}/work`)
      .then((d) => { if (alive) setWork({ loading: false, ...d }); })
      .catch((e) => { if (alive) setWork({ loading: false, error: errorText(e) }); });
    return () => { alive = false; };
  }, [viewing]);

  // Headline numbers for the assigned-vs-idle strip.
  const stats = useMemo(() => {
    let assigned = 0, idle = 0, overdue = 0;
    for (const e of employees) {
      if (e.workload?.status === "assigned") assigned += 1; else idle += 1;
      overdue += e.workload?.overdue || 0;
    }
    return { total: employees.length, assigned, idle, overdue };
  }, [employees]);

  const visible = useMemo(
    () => employees.filter((e) => {
      if (workFilter === "assigned") return e.workload?.status === "assigned";
      if (workFilter === "idle") return e.workload?.status !== "assigned";
      return true;
    }),
    [employees, workFilter]
  );

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const designationsFor = (department) =>
    designations.filter((d) => d.department === department);

  const submitAdd = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api.post("/api/employees", {
        ...form,
        baseSalary: Number(form.baseSalary),
        skills: parseSkills(form.skills),
        reportIds: form.reportIds,
        emergencyContact: { name: form.emergencyName, phone: form.emergencyPhone },
      });
      toast(d.message);
      setShowAdd(false);
      setCreatedCreds({
        name: form.fullName,
        email: form.email,
        code: d.employee?.employeeCode,
        tempPassword: d.tempPassword,
      });
      setForm(EMPTY_FORM);
      reloadList();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put(`/api/employees/${editing._id}`, {
        fullName: editing.fullName, phone: editing.phone, address: editing.address,
        department: editing.department, designation: editing.designation,
        skills: parseSkills(editing.skillsText),
        baseSalary: editing.baseSalary === "" ? undefined : Number(editing.baseSalary), status: editing.status,
        ...(editing.user?.role === "manager" ? { reportIds: editing.reportIds || [] } : {}),
      });
      toast("Employee updated");
      setEditing(null);
      reloadList();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (emp) => {
    try {
      const d = await api.post(`/api/employees/${emp._id}/toggle-status`);
      toast(d.message);
      reloadList();
    } catch (e) { toastError(toast, e); }
  };

  const uploadDoc = async (emp, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("name", file.name);
    try {
      const d = await api.post(`/api/employees/${emp._id}/documents`, fd);
      toast(d.message);
      if (viewing?._id === emp._id) setViewing({ ...viewing, documents: d.employee.documents });
    } catch (e) { toastError(toast, e); }
  };

  // Announcements are composed in-app so the audience is visible before anything
  // is sent: a manager's assigned employees, or every active user for admin/HR.
  const openAnnouncement = () => setAnnounce({ title: "", body: "", sending: false });

  const sendAnnouncement = async (event) => {
    event.preventDefault();
    const title = announce.title.trim();
    const body = announce.body.trim();
    if (!title || !body) return;
    setAnnounce((prev) => ({ ...prev, sending: true }));
    try {
      const d = await api.post("/api/announcements", { title, body });
      toast(d.message);
      setAnnounce(null);
    } catch (err) {
      toastError(toast, err);
      setAnnounce((prev) => (prev ? { ...prev, sending: false } : prev));
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Employees</div>
          <div className="page-desc">
            {employees.length} staff members · {stats.assigned} assigned work · {stats.idle} idle
          </div>
        </div>
        {canAnnounce && (
          <div className="flex">
            <button className="btn btn-outline" onClick={openAnnouncement}>
              <Mail size={15} /> {isManager ? "Announce to my team" : "Announce"}
            </button>
            {isHr && (
              <button className="btn btn-primary" onClick={() => { setForm({ ...EMPTY_FORM, department: departments[0]?.name || "" }); setShowAdd(true); }}><Plus size={16} /> Add employee</button>
            )}
          </div>
        )}
      </div>

      <div className="toolbar">
        <div className="input flex employee-search">
          <Search size={15} style={{ marginLeft: 12, color: "var(--muted)" }} />
          <input style={{ border: "none", outline: "none", padding: "10px 0", flex: 1, background: "transparent", fontSize: 13.5 }} placeholder="Search name, code, designation..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="select" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
        </select>
      </div>

      {!loading && employees.length > 0 && (
        <>
          <div className="stat-grid" style={{ marginBottom: 16 }}>
            <div className="stat">
              <div className="stat-top"><Users size={16} /></div>
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Employees</div>
            </div>
            <div className="stat">
              <div className="stat-top" style={{ color: "var(--success)" }}><Briefcase size={16} /></div>
              <div className="stat-value">{stats.assigned}</div>
              <div className="stat-label">Assigned work</div>
            </div>
            <div className="stat">
              <div className="stat-top" style={{ color: "var(--muted)" }}><Coffee size={16} /></div>
              <div className="stat-value">{stats.idle}</div>
              <div className="stat-label">Idle</div>
            </div>
            <div className="stat">
              <div className="stat-top" style={{ color: "var(--danger)" }}><AlertTriangle size={16} /></div>
              <div className="stat-value">{stats.overdue}</div>
              <div className="stat-label">Overdue tasks</div>
            </div>
          </div>

          <div className="work-tabs" style={{ marginBottom: 14 }}>
            {WORK_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`work-tab ${workFilter === t.key ? "active" : ""}`}
                onClick={() => setWorkFilter(t.key)}
              >
                {t.label}
                <span className="work-count">
                  {t.key === "all" ? stats.total : t.key === "assigned" ? stats.assigned : stats.idle}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {loading ? <Spinner /> : employees.length === 0 ? (
        <EmptyState icon={Users} title="No employees found" hint="Try adjusting your search" />
      ) : visible.length === 0 ? (
        <EmptyState icon={Users} title={`No ${workFilter} employees`} hint="Switch the filter above to see more" />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr><th>Employee</th><th>Department</th><th>Designation</th><th>Work</th><th>Salary</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {visible.map((emp) => (
                  <tr key={emp._id}>
                    <td>
                      <div className="flex">
                        <Avatar person={emp} size={34} fontSize={12} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{emp.fullName}</div>
                          <div className="small muted">{emp.employeeCode}</div>
                        </div>
                      </div>
                    </td>
                    <td>{emp.department}</td>
                    <td>{emp.designation}</td>
                    <td>
                      <div className="flex" style={{ gap: 6, flexWrap: "wrap" }}>
                        <WorkBadge w={emp.workload} />
                        {emp.workload?.overdue > 0 && (
                          <span className="badge badge-danger" title="Active assignments past their due date">
                            <AlertTriangle size={11} /> {emp.workload.overdue} late
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{emp.baseSalary?.toLocaleString()} PKR</td>
                    <td><StatusBadge status={emp.user?.isActive === false ? "inactive" : emp.status} /></td>
                    <td>
                      <div className="flex" style={{ gap: 6, justifyContent: "flex-end" }}>
                        <button className="btn btn-sm btn-outline" onClick={() => setViewing(emp)}>View</button>
                        {isHr && (
                          <button
                            className="btn btn-sm btn-outline"
                            onClick={() => setEditing({
                              ...emp,
                              skillsText: (emp.skills || []).join(", "),
                              reportIds: reportOptions
                                .filter((p) => String(p.reportingManager?._id) === String(emp._id))
                                .map((p) => p._id),
                            })}
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        {canToggleStatus(emp) && (
                          <button
                            className={`btn btn-sm ${emp.user?.isActive === false ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleStatus(emp)}
                            title={emp.user?.isActive === false ? "Activate employee" : "Deactivate employee"}
                            aria-label={emp.user?.isActive === false ? "Activate employee" : "Deactivate employee"}
                          >
                            <Power size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add modal */}
      {showAdd && (
        <Modal title="Add employee" onClose={() => setShowAdd(false)} wide>
          <form onSubmit={submitAdd}>
            <div className="form-row">
              <div className="field"><label className="label">Full name *</label><input className="input" required value={form.fullName} onChange={(e) => setF("fullName", e.target.value)} /></div>
              <div className="field"><label className="label">Email *</label><input className="input" type="email" required value={form.email} onChange={(e) => setF("email", e.target.value)} /></div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">Department *</label>
                <select
                  className="select"
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value, designation: "" }))}
                >
                  {!departments.some((d) => d.name === form.department) && (
                    <option value={form.department} disabled>{form.department || "Select department"}</option>
                  )}
                  {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label">Designation *</label>
                <select
                  className="select"
                  required
                  value={form.designation}
                  onChange={(e) => setF("designation", e.target.value)}
                  disabled={!form.department}
                >
                  <option value="">{form.department ? "Select designation" : "Select department first"}</option>
                  {designationsFor(form.department).map((d) => (
                    <option key={d._id} value={d.title}>{d.title}</option>
                  ))}
                </select>
                {form.department && designationsFor(form.department).length === 0 && (
                  <span className="small muted">No designations for this department yet — add one in Organization.</span>
                )}
              </div>
            </div>
            <div className="form-row">
              <div className="field"><label className="label">Base salary (PKR) *</label><input className="input" type="number" required min="0" value={form.baseSalary} onChange={(e) => setF("baseSalary", e.target.value)} /></div>
              <div className="field"><label className="label">Joining date</label><input className="input" type="date" value={form.joiningDate} onChange={(e) => setF("joiningDate", e.target.value)} /></div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">System role</label>
                <select
                  className="select"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({
                    ...f,
                    role: e.target.value,
                    reportIds: e.target.value === "manager" ? f.reportIds : [],
                  }))}
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  {user.role === "admin" && <option value="hr">HR</option>}
                </select>
              </div>
              <div className="field">
                <label className="label">Employment type</label>
                <select className="select" value={form.employmentType} onChange={(e) => setF("employmentType", e.target.value)}>
                  <option value="full-time">Full-time</option>
                  <option value="part-time">Part-time</option>
                  <option value="intern">Intern</option>
                  <option value="contract">Contract</option>
                </select>
              </div>
            </div>
            {form.role === "manager" && (
              <div className="field">
                <label className="label">Direct reports</label>
                <p className="small muted" style={{ margin: "0 0 8px" }}>
                  Select the employees who will report to this manager. Leave approval routing and manager scope use this list.
                </p>
                <ReportPicker
                  people={reportOptions}
                  selectedIds={form.reportIds}
                  onToggle={(id) =>
                    setForm((f) => ({
                      ...f,
                      reportIds: f.reportIds.includes(id)
                        ? f.reportIds.filter((reportId) => reportId !== id)
                        : [...f.reportIds, id],
                    }))
                  }
                />
                <span className="small muted">
                  {form.reportIds.length} direct report{form.reportIds.length === 1 ? "" : "s"} selected
                </span>
              </div>
            )}
            <div className="field">
              <label className="label">Skills</label>
              <input
                className="input"
                value={form.skills}
                onChange={(e) => setF("skills", e.target.value)}
                placeholder="e.g. React, Node.js, MongoDB"
              />
              <span className="small muted">Comma-separated; the assignment engine uses these to rank people</span>
            </div>
            <div className="field">
              <label className="label">Home address</label>
              <textarea
                className="textarea"
                rows={2}
                value={form.address}
                onChange={(e) => setF("address", e.target.value)}
                placeholder="House, street, area, city"
              />
            </div>
            <div className="form-row">
              <div className="field"><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => setF("phone", e.target.value)} /></div>
              <div className="field"><label className="label">Emergency contact phone</label><input className="input" value={form.emergencyPhone} onChange={(e) => setF("emergencyPhone", e.target.value)} /></div>
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Creating..." : "Create employee"}</button>
            <p className="small muted mt-1" style={{ textAlign: "center" }}>A temporary password is generated and emailed (or captured in the Email Inbox).</p>
          </form>
        </Modal>
      )}

      {/* New-credentials modal — without this the admin has no way to learn the
          generated password and cannot sign in as the new employee. */}
      {createdCreds && (
        <Modal title="Employee created" onClose={() => setCreatedCreds(null)}>
          <p className="muted" style={{ fontSize: 13.5 }}>
            Share these sign-in details with {createdCreds.name}{createdCreds.code ? ` (${createdCreds.code})` : ""}.
          </p>
          <div className="field">
            <label className="label">Email</label>
            <input className="input" readOnly value={createdCreds.email} />
          </div>
          <div className="field">
            <label className="label">Temporary password</label>
            <input className="input" readOnly value={createdCreds.tempPassword || "—"} />
          </div>
          <button
            className="btn btn-primary btn-block"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`Email: ${createdCreds.email}\nTemporary password: ${createdCreds.tempPassword}`);
                toast("Credentials copied");
              } catch {
                toast("Copy the password manually", "error");
              }
            }}
          >
            <Copy size={15} /> Copy credentials
          </button>
          <p className="small muted mt-1" style={{ textAlign: "center" }}>
            Also captured in the Email Inbox. They will set their own password before the workspace opens.
          </p>
        </Modal>
      )}

      {/* Edit modal */}
      {editing && (
        <Modal title={`Edit — ${editing.fullName}`} onClose={() => setEditing(null)} wide>
          <form onSubmit={submitEdit}>
            <div className="small muted" style={{ marginBottom: 12 }}>
              System role: <strong style={{ textTransform: "capitalize" }}>{editing.user?.role || "employee"}</strong>
              {editing.user?.role === "manager" ? " — manage this manager's direct reports below." : ""}
            </div>
            <div className="form-row">
              <div className="field"><label className="label">Full name</label><input className="input" value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} /></div>
              <div className="field"><label className="label">Phone</label><input className="input" value={editing.phone || ""} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
            </div>
            <div className="field">
              <label className="label">Home address</label>
              <textarea
                className="textarea"
                rows={2}
                value={editing.address || ""}
                onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                placeholder="House, street, area, city"
              />
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">Department</label>
                <select
                  className="select"
                  value={editing.department}
                  onChange={(e) => {
                    const department = e.target.value;
                    setEditing((prev) => ({
                      ...prev,
                      department,
                      designation: designations.some(
                        (d) => d.title === prev.designation && d.department === department
                      )
                        ? prev.designation
                        : "",
                    }));
                  }}
                >
                  {!departments.some((d) => d.name === editing.department) && (
                    <option value={editing.department}>{editing.department}</option>
                  )}
                  {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label">Designation</label>
                <select
                  className="select"
                  value={editing.designation}
                  onChange={(e) => setEditing({ ...editing, designation: e.target.value })}
                >
                  <option value="">Select designation</option>
                  {designationsFor(editing.department).map((d) => (
                    <option key={d._id} value={d.title}>{d.title}</option>
                  ))}
                  {editing.designation &&
                    !designationsFor(editing.department).some((d) => d.title === editing.designation) && (
                      <option value={editing.designation}>{editing.designation}</option>
                    )}
                </select>
              </div>
            </div>
            {editing.user?.role === "manager" && (
              <div className="field">
                <label className="label">Direct reports</label>
                <p className="small muted" style={{ margin: "0 0 8px" }}>
                  Choose who reports to {editing.fullName}. Add or remove employees here; leave approval routing and manager scope use this list.
                </p>
                <ReportPicker
                  people={reportOptions.filter((p) => String(p._id) !== String(editing._id))}
                  selectedIds={editing.reportIds || []}
                  onToggle={(id) =>
                    setEditing((prev) => {
                      const selected = prev.reportIds || [];
                      return {
                        ...prev,
                        reportIds: selected.includes(id)
                          ? selected.filter((reportId) => reportId !== id)
                          : [...selected, id],
                      };
                    })
                  }
                />
                <span className="small muted">
                  {(editing.reportIds || []).length} direct report{(editing.reportIds || []).length === 1 ? "" : "s"} selected
                </span>
              </div>
            )}
            <div className="field">
              <label className="label">Skills</label>
              <input
                className="input"
                value={editing.skillsText || ""}
                onChange={(e) => setEditing({ ...editing, skillsText: e.target.value })}
                placeholder="e.g. React, Node.js, MongoDB"
              />
              <span className="small muted">Comma-separated; used by the assignment engine</span>
            </div>
            <div className="form-row">
              <div className="field"><label className="label">Base salary (PKR)</label><input className="input" type="number" value={editing.baseSalary} onChange={(e) => setEditing({ ...editing, baseSalary: e.target.value })} /></div>
              <div className="field">
                <label className="label">Status</label>
                <select className="select" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                  {["active", "on-leave", "resigned"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>
          </form>
        </Modal>
      )}

      {/* View modal */}
      {viewing && (
        <Modal title={`${viewing.fullName} — ${viewing.employeeCode}`} onClose={() => setViewing(null)} wide>
          <div className="flex mb-2" style={{ gap: 16 }}>
            <Avatar person={viewing} size={60} fontSize={21} className="avatar-lg" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{viewing.designation}</div>
              <div className="muted small">{viewing.department} • {viewing.employmentType} • joined {new Date(viewing.joiningDate).toLocaleDateString()}</div>
              <div className="mt-1"><StatusBadge status={viewing.user?.isActive === false ? "inactive" : viewing.status} /></div>
            </div>
          </div>

          <div className="grid-2-even">
            <div>
              <b className="small">Contact</b>
              <div className="small muted mt-1">📞 {viewing.phone || "—"}</div>
              <div className="small muted">📧 {viewing.user?.email || "—"}</div>
              <div className="small muted">🏠 {viewing.address || "—"}</div>
              <div className="small muted">🚨 {viewing.emergencyContact?.name || "—"} ({viewing.emergencyContact?.phone || "—"})</div>
            </div>
            <div>
              <b className="small">Compensation</b>
              <div className="small muted mt-1">Base: {viewing.baseSalary?.toLocaleString()} PKR/month</div>
              <div className="small muted">Daily rate ≈ {Math.round(viewing.baseSalary / 22).toLocaleString()} PKR</div>
            </div>
          </div>

          {viewing.skills?.length > 0 && (
            <div className="mt-2">
              <b className="small">Skills</b>
              <div className="chip-row mt-1">
                {viewing.skills.map((skill) => (
                  <span className="badge badge-primary" key={skill}>{skill}</span>
                ))}
              </div>
            </div>
          )}

          <b className="small" style={{ display: "block", marginTop: 18 }}>Current work</b>
          {!work || work.loading ? (
            <div className="small muted mt-1">Loading assignments…</div>
          ) : work.error ? (
            <div className="small muted mt-1">{work.error}</div>
          ) : work.tasks?.length ? (
            <div className="mt-1">
              <div className="small muted mb-1">
                {work.workload.active} active · {work.workload.completed} completed
                {work.workload.overdue > 0 ? ` · ${work.workload.overdue} overdue` : ""}
                {" — "}
                <b style={{ color: work.workload.status === "assigned" ? "var(--success)" : "var(--muted)" }}>
                  {work.workload.status === "assigned" ? "Currently assigned" : "Idle"}
                </b>
              </div>
              {work.tasks.slice(0, 6).map((t) => {
                const meta = TASK_STATUS_META[t.status] || { label: t.status, cls: "badge-muted" };
                const late = t.status !== "completed" && t.dueDate && new Date(t.dueDate) < new Date();
                return (
                  <div key={t._id} className={`work-task ${late ? "overdue" : ""}`}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{t.title}</div>
                      <div className="small muted">
                        {t.priority} priority
                        {t.dueDate ? ` · due ${new Date(t.dueDate).toLocaleDateString()}` : ""}
                        {t.assignedBy?.name ? ` · by ${t.assignedBy.name}` : ""}
                      </div>
                    </div>
                    <span className={`badge ${meta.cls}`}>{meta.label}</span>
                  </div>
                );
              })}
              {work.tasks.length > 6 && <div className="small muted mt-1">+{work.tasks.length - 6} more</div>}
            </div>
          ) : (
            <div className="small muted mt-1">No work assigned — this employee is idle.</div>
          )}

          <b className="small" style={{ display: "block", marginTop: 18 }}>Company assets</b>
          {viewing.assignedAssets?.length ? (
            <div className="flex mt-1" style={{ flexWrap: "wrap", gap: 8 }}>
              {viewing.assignedAssets.map((a, i) => (
                <span key={i} className="badge badge-primary"><Package size={11} /> {a.name} {a.serial ? `(${a.serial})` : ""}</span>
              ))}
            </div>
          ) : <div className="small muted mt-1">No assets assigned</div>}

          <b className="small" style={{ display: "block", marginTop: 18 }}>Documents</b>
          {viewing.documents?.length ? (
            viewing.documents.map((doc, i) => (
              <div key={i} className="small mt-1">
                📄 <a href={doc.url} target="_blank" rel="noreferrer">{doc.name}</a>
              </div>
            ))
          ) : <div className="small muted mt-1">No documents uploaded</div>}
          {isHr && (
            <label className="btn btn-sm btn-outline mt-1" style={{ cursor: "pointer" }}>
              <Upload size={14} /> Upload document
              <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={(e) => uploadDoc(viewing, e.target.files[0])} />
            </label>
          )}
        </Modal>
      )}

      {announce && (
        <Modal
          title={isManager ? "Message your team" : "Send announcement"}
          onClose={() => setAnnounce(null)}
        >
          <form onSubmit={sendAnnouncement}>
            <div className="field" style={{ marginBottom: 12 }}>
              <label className="label">Title</label>
              <input
                className="input"
                value={announce.title}
                onChange={(event) =>
                  setAnnounce((prev) => ({ ...prev, title: event.target.value }))
                }
                placeholder="e.g. Office closed on Friday"
                autoFocus
              />
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label className="label">Message</label>
              <textarea
                className="input"
                rows={5}
                style={{ resize: "vertical" }}
                value={announce.body}
                onChange={(event) =>
                  setAnnounce((prev) => ({ ...prev, body: event.target.value }))
                }
                placeholder="Write the message your team will receive…"
              />
            </div>

            <div
              className="card"
              style={{
                background: "var(--bg)",
                borderRadius: 10,
                padding: "12px 14px",
                marginBottom: 14,
              }}
            >
              {isManager ? (
                <>
                  <div className="small fw-600">
                    {employees.length
                      ? `This message goes to your ${employees.length} assigned employee${employees.length === 1 ? "" : "s"}:`
                      : "No employees are assigned to you yet."}
                  </div>
                  {employees.length ? (
                    <div className="flex" style={{ flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                      {employees.map((emp) => (
                        <span key={emp._id} className="badge badge-primary">
                          {emp.fullName} · {emp.department}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="small muted" style={{ marginTop: 6 }}>
                      Ask an admin to assign people to you on the Organization page.
                    </div>
                  )}
                </>
              ) : (
                <div className="small">
                  This goes to <b>every active user account</b> except your own — employees,
                  managers and HR included.
                </div>
              )}
            </div>

            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setAnnounce(null)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={
                  announce.sending ||
                  !announce.title.trim() ||
                  !announce.body.trim() ||
                  (isManager && employees.length === 0)
                }
              >
                <Send size={15} />{" "}
                {announce.sending
                  ? "Sending…"
                  : isManager
                    ? `Send to ${employees.length} employee${employees.length === 1 ? "" : "s"}`
                    : "Send announcement"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
