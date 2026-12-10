import { useEffect, useState } from "react";
import { UserPlus, Search, Briefcase, CheckCircle2, XCircle, Pencil, Trash2, Mail, KeyRound } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Modal, Spinner, EmptyState, StatCard } from "../components/ui.jsx";

const STAGES = [
  { value: "applied", label: "Applied", tone: "badge-muted" },
  { value: "screening", label: "Screening", tone: "badge-info" },
  { value: "interview", label: "Interview", tone: "badge-warning" },
  { value: "offer", label: "Offer", tone: "badge-primary" },
  { value: "hired", label: "Hired", tone: "badge-success" },
  { value: "rejected", label: "Rejected", tone: "badge-danger" },
];

const EMPTY_FORM = {
  fullName: "",
  email: "",
  phone: "",
  position: "",
  department: "",
  source: "",
  expectedSalary: "",
  notes: "",
};

const stageMeta = (stage) => STAGES.find((s) => s.value === stage) || STAGES[0];

export default function Recruitment() {
  const { toast } = useData();
  const [candidates, setCandidates] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [search, setSearch] = useState("");

  const [form, setForm] = useState(null); // { ...fields, _id? }
  const [hiring, setHiring] = useState(null); // candidate
  const [hireForm, setHireForm] = useState(null);
  const [hired, setHired] = useState(null); // result with temp password

  const load = async (isAlive) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (stage) params.set("stage", stage);
      if (search.trim()) params.set("q", search.trim());
      const [c, d, g] = await Promise.all([
        api.get(`/api/recruitment/candidates?${params.toString()}`),
        api.get("/api/departments"),
        api.get("/api/designations"),
      ]);
      if (isAlive && !isAlive()) return;
      setCandidates(c.candidates || []);
      setDepartments(d.departments || []);
      setDesignations((g.designations || []).filter((x) => x.isActive));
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
  }, [stage]);

  const openAdd = () => setForm({ ...EMPTY_FORM, department: departments[0]?.name || "" });
  const openEdit = (c) =>
    setForm({
      _id: c._id,
      fullName: c.fullName || "",
      email: c.email || "",
      phone: c.phone || "",
      position: c.position || "",
      department: c.department || "",
      source: c.source || "",
      expectedSalary: c.expectedSalary ?? "",
      notes: c.notes || "",
    });

  const save = async (e) => {
    e.preventDefault();
    if (!form?.fullName.trim() || !form?.email.trim() || !form?.position.trim()) return;
    setBusy(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone,
        position: form.position.trim(),
        department: form.department || "",
        source: form.source,
        expectedSalary: form.expectedSalary,
        notes: form.notes,
      };
      const res = form._id
        ? await api.put(`/api/recruitment/candidates/${form._id}`, payload)
        : await api.post("/api/recruitment/candidates", payload);
      toast(res.message);
      setForm(null);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const moveStage = async (c, nextStage) => {
    try {
      const res = await api.put(`/api/recruitment/candidates/${c._id}`, { stage: nextStage });
      toast(res.message);
      load();
    } catch (e) {
      toastError(toast, e);
    }
  };

  const designationsFor = (department) =>
    designations.filter((d) => d.department === department);

  const openHire = (c) => {
    const department = c.department || departments[0]?.name || "";
    const position = String(c.position || "").trim();
    const matched = designationsFor(department).find(
      (d) => d.title.toLowerCase() === position.toLowerCase()
    );
    setHiring(c);
    setHireForm({
      department,
      designation: matched?.title || "",
      baseSalary: c.expectedSalary ?? "",
      joiningDate: new Date().toISOString().slice(0, 10),
    });
  };

  const hire = async (e) => {
    e.preventDefault();
    if (!hiring || !hireForm) return;
    setBusy(true);
    try {
      const res = await api.post(`/api/recruitment/candidates/${hiring._id}/hire`, hireForm);
      setHiring(null);
      setHireForm(null);
      setHired({ ...res, candidateName: hiring.fullName, email: hiring.email });
      toast(res.message);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c) => {
    if (!confirm(`Remove ${c.fullName} from the recruitment pipeline?`)) return;
    try {
      const res = await api.del(`/api/recruitment/candidates/${c._id}`);
      toast(res.message);
      load();
    } catch (e) {
      toastError(toast, e);
    }
  };

  const total = candidates.length;
  const active = candidates.filter((c) => !["hired", "rejected"].includes(c.stage)).length;
  const hiredCount = candidates.filter((c) => c.stage === "hired").length;
  const rejected = candidates.filter((c) => c.stage === "rejected").length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Recruitment</div>
          <div className="page-desc">{total} candidate(s) in this view · {active} in progress · {hiredCount} hired</div>
        </div>
        <button className="btn btn-primary" onClick={openAdd}><UserPlus size={16} /> Add candidate</button>
      </div>

      <div className="stat-grid">
        <StatCard icon={Briefcase} color="#4f46e5" value={total} label="Candidates" />
        <StatCard icon={Search} color="#0284c7" value={active} label="In progress" />
        <StatCard icon={CheckCircle2} color="#059669" value={hiredCount} label="Hired" />
        <StatCard icon={XCircle} color="#dc2626" value={rejected} label="Rejected" />
      </div>

      <div className="toolbar mt-2">
        <div className="input flex employee-search">
          <Search size={15} style={{ marginLeft: 12, color: "var(--muted)" }} />
          <input
            style={{ border: "none", outline: "none", padding: "10px 0", flex: 1, background: "transparent", fontSize: 13.5 }}
            placeholder="Search name, email, position or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") load(); }}
          />
        </div>
        <div className="flex" style={{ flexWrap: "wrap", gap: 6 }}>
          <button className={`btn btn-sm ${stage === "" ? "btn-primary" : "btn-outline"}`} onClick={() => setStage("")}>All</button>
          {STAGES.map((s) => (
            <button
              key={s.value}
              className={`btn btn-sm ${stage === s.value ? "btn-primary" : "btn-outline"}`}
              onClick={() => setStage(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? <Spinner /> : candidates.length === 0 ? (
          <EmptyState icon={UserPlus} title="No candidates" hint="Add a candidate to start the hiring pipeline" />
        ) : (
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Position</th>
                  <th>Department</th>
                  <th>Source</th>
                  <th>Expected</th>
                  <th>Stage</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <b>{c.fullName}</b>
                      <div className="small muted">{c.email}{c.phone ? ` · ${c.phone}` : ""}</div>
                    </td>
                    <td>{c.position}</td>
                    <td>{c.department || "—"}</td>
                    <td className="small muted">{c.source || "—"}</td>
                    <td>{c.expectedSalary ? `${Number(c.expectedSalary).toLocaleString()} PKR` : "—"}</td>
                    <td>
                      {c.stage === "hired" ? (
                        <span className={`badge ${stageMeta(c.stage).tone}`}>{stageMeta(c.stage).label}</span>
                      ) : (
                        <select
                          className="select"
                          value={c.stage}
                          onChange={(e) => moveStage(c, e.target.value)}
                          style={{ minWidth: 120 }}
                        >
                          {STAGES.filter((s) => s.value !== "hired").map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      )}
                      {c.hiredEmployee && (
                        <div className="small muted">{c.hiredEmployee.employeeCode}</div>
                      )}
                    </td>
                    <td>
                      <div className="flex" style={{ justifyContent: "flex-end" }}>
                        {c.stage !== "hired" && (
                          <>
                            <button className="btn btn-sm btn-success" onClick={() => openHire(c)}>Hire</button>
                            <button className="btn btn-sm btn-outline" title="Edit candidate" onClick={() => openEdit(c)}><Pencil size={13} /></button>
                            <button className="btn btn-sm btn-danger" title="Remove candidate" onClick={() => remove(c)}><Trash2 size={13} /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <Modal title={form._id ? "Edit candidate" : "Add candidate"} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <div className="form-grid">
              <div>
                <label className="field-label">Full name <span className="required">*</span></label>
                <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
              </div>
              <div>
                <label className="field-label">Email <span className="required">*</span></label>
                <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              <div>
                <label className="field-label">Phone</label>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Position applied for <span className="required">*</span></label>
                <input className="input" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} required />
              </div>
              <div>
                <label className="field-label">Department</label>
                <select className="select" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
                  <option value="">—</option>
                  {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Source</label>
                <input className="input" placeholder="Referral, LinkedIn, careers page…" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Expected salary (PKR)</label>
                <input className="input" type="number" min={0} value={form.expectedSalary} onChange={(e) => setForm({ ...form, expectedSalary: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Notes</label>
                <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", marginTop: 14 }}>
              <button type="button" className="btn btn-outline" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : form._id ? "Save changes" : "Add candidate"}</button>
            </div>
          </form>
        </Modal>
      )}

      {hiring && hireForm && (
        <Modal title={`Hire ${hiring.fullName}`} onClose={() => { setHiring(null); setHireForm(null); }}>
          <form onSubmit={hire}>
            <p className="muted small" style={{ marginTop: 0 }}>
              Creates an employee account with a temporary password. The welcome email is captured in the Outbox.
            </p>
            <div className="form-grid">
              <div>
                <label className="field-label">Department <span className="required">*</span></label>
                <select
                  className="select"
                  value={hireForm.department}
                  onChange={(e) => setHireForm({ ...hireForm, department: e.target.value, designation: "" })}
                  required
                >
                  <option value="">—</option>
                  {departments.map((d) => <option key={d._id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Designation <span className="required">*</span></label>
                <select
                  className="select"
                  value={hireForm.designation}
                  onChange={(e) => setHireForm({ ...hireForm, designation: e.target.value })}
                  disabled={!hireForm.department}
                  required
                >
                  <option value="">{hireForm.department ? "Select designation" : "Select department first"}</option>
                  {designationsFor(hireForm.department).map((d) => (
                    <option key={d._id} value={d.title}>{d.title}</option>
                  ))}
                </select>
                {hireForm.department && designationsFor(hireForm.department).length === 0 && (
                  <span className="small muted">No designations for this department yet — add one in Organization.</span>
                )}
              </div>
              <div>
                <label className="field-label">Base salary (PKR) <span className="required">*</span></label>
                <input className="input" type="number" min={1} value={hireForm.baseSalary} onChange={(e) => setHireForm({ ...hireForm, baseSalary: e.target.value })} required />
              </div>
              <div>
                <label className="field-label">Joining date</label>
                <input className="input" type="date" value={hireForm.joiningDate} onChange={(e) => setHireForm({ ...hireForm, joiningDate: e.target.value })} />
              </div>
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", marginTop: 14 }}>
              <button type="button" className="btn btn-outline" onClick={() => { setHiring(null); setHireForm(null); }}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>{busy ? "Hiring…" : "Hire as employee"}</button>
            </div>
          </form>
        </Modal>
      )}

      {hired && (
        <Modal title="Employee created" onClose={() => setHired(null)}>
          <p><b>{hired.candidateName}</b> is now employee <b>{hired.employee?.employeeCode}</b> in {hired.employee?.department}.</p>
          <div className="card" style={{ background: "var(--bg)", border: "1px dashed var(--border)" }}>
            <div className="small muted">Sign-in email</div>
            <div className="fw-600"><Mail size={14} /> {hired.email || "—"}</div>
            <div className="small muted mt-2"><KeyRound size={13} /> Temporary password (shown once)</div>
            <div className="fw-600">{hired.tempPassword}</div>
            <div className="small muted mt-2">
              They will set their own password before the workspace opens.
            </div>
          </div>
          <div className="flex" style={{ justifyContent: "flex-end", marginTop: 14 }}>
            <button className="btn btn-primary" onClick={() => setHired(null)}>Done</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
