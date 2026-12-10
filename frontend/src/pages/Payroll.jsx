import { useEffect, useState } from "react";
import { Banknote, Play, Trash2, Download, Plus, SlidersHorizontal, AlertTriangle } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Modal, Spinner, EmptyState, StatCard } from "../components/ui.jsx";

const sumBy = (rows = [], type) =>
  rows.filter((r) => r.type === type).reduce((s, r) => s + Number(r.amount || 0), 0);

const fmt = (value) => Number(value || 0).toLocaleString();

export default function Payroll() {
  const { user } = useAuth();
  const { toast } = useData();
  // Admin and HR both run payroll and can set an employee's adjustments.
  const canManage = ["admin", "hr"].includes(user?.role);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [periodReady, setPeriodReady] = useState(false);
  const [payrolls, setPayrolls] = useState([]);
  const [preview, setPreview] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Per-employee adjustment dialog, used before the period is generated.
  const [editing, setEditing] = useState(null);
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = async (isAlive) => {
    setLoading(true);
    try {
      const [slips, worksheet] = await Promise.all([
        api.get(`/api/payroll?period=${period}`),
        api.get(`/api/payroll/preview?period=${period}`),
      ]);
      if (isAlive && !isAlive()) return;
      setPayrolls(slips.payrolls || []);
      setPreview(worksheet.preview || []);
    } catch (e) {
      if (!isAlive || isAlive()) toastError(toast, e);
    } finally {
      if (!isAlive || isAlive()) setLoading(false);
    }
  };

  // Open on the newest month that has pay slips, so the page shows history
  // instead of an empty current month. Falls back to the current month.
  useEffect(() => {
    let alive = true;
    api.get("/api/payroll/periods")
      .then((d) => { if (alive && d.periods?.length) setPeriod(d.periods[0]); })
      .catch(() => { /* keep the current month */ })
      .finally(() => { if (alive) setPeriodReady(true); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!periodReady) return undefined;
    let alive = true;
    load(() => alive);
    return () => { alive = false; };
  }, [period, periodReady]);

  const generated = payrolls.length > 0;

  const generate = async () => {
    if (!confirm(`Generate payroll for ${period}? Salary is calculated for all active employees using attendance and the adjustments saved on this worksheet.`)) return;
    setBusy(true);
    try {
      const d = await api.post("/api/payroll/generate", { period });
      toast(d.message);
      load();
    } catch (e) {
      toastError(toast, e);
    } finally {
      setBusy(false);
    }
  };

  const deletePeriod = async () => {
    if (!confirm(`Delete ALL pay slips for ${period}? Do this to change adjustments and regenerate.`)) return;
    try {
      const d = await api.del(`/api/payroll/period/${period}`);
      toast(d.message);
      load();
    } catch (e) { toastError(toast, e); }
  };

  const openAdjust = (row) => {
    setEditing(row);
    setRows((row.adjustments || []).map((a) => ({ type: a.type, label: a.label, amount: String(a.amount) })));
  };

  const setRow = (index, patch) =>
    setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const addRow = () => setRows((list) => [...list, { type: "deduction", label: "", amount: "" }]);
  const removeRow = (index) => setRows((list) => list.filter((_, i) => i !== index));

  const saveAdjust = async (e) => {
    e.preventDefault();
    const adjustments = rows
      .map((r) => ({ type: r.type, label: r.label.trim(), amount: Math.round(Number(r.amount)) }))
      .filter((r) => r.label || Number.isFinite(r.amount));
    if (adjustments.some((r) => !r.label || !Number.isFinite(r.amount) || r.amount <= 0)) {
      toast("Every line needs a reason and an amount greater than zero", "error");
      return;
    }
    setSaving(true);
    try {
      const d = await api.put("/api/payroll/adjustments", {
        period,
        employeeId: editing.employeeId,
        adjustments,
      });
      toast(d.message);
      setEditing(null);
      load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setSaving(false);
    }
  };

  const totalNet = payrolls.reduce((s, p) => s + p.netSalary, 0);
  const totalGross = payrolls.reduce((s, p) => s + p.grossSalary, 0);
  const worksheetNet = preview.reduce((s, p) => s + p.net, 0);

  // Live figures for the employee being adjusted.
  const autoDeductions = editing ? editing.autoDeductions.reduce((s, c) => s + c.amount, 0) : 0;
  const autoEarnings = editing ? editing.autoEarnings.reduce((s, c) => s + c.amount, 0) : 0;
  const previewGross = (editing?.base || 0) + autoEarnings + sumBy(rows, "earning");
  const previewDeductions = autoDeductions + sumBy(rows, "deduction");
  const previewNet = previewGross - previewDeductions;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Payroll</div>
          <div className="page-desc">
            {canManage
              ? "Review the salary worksheet and set deductions per employee before generating pay slips"
              : "Read-only payroll report — generation is handled by HR"}
          </div>
        </div>
        <div className="flex">
          <input className="input" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} style={{ width: 170 }} />
          {canManage && generated && (
            <button className="btn btn-outline" onClick={deletePeriod} title="Delete this period's slips to change adjustments and regenerate">
              <Trash2 size={15} />
            </button>
          )}
          {canManage && !generated && (
            <button className="btn btn-primary" onClick={generate} disabled={busy || loading}>
              <Play size={16} /> {busy ? "Processing..." : "Generate payroll"}
            </button>
          )}
        </div>
      </div>

      {loading ? <Spinner /> : generated ? (
        <>
          <div className="stat-grid">
            <StatCard icon={Banknote} color="#4f46e5" value={payrolls.length} label="Pay slips generated" />
            <StatCard icon={Banknote} color="#059669" value={`${(totalGross / 1000).toFixed(0)}k`} label="Gross total (PKR)" />
            <StatCard icon={Banknote} color="#0ea5e9" value={`${(totalNet / 1000).toFixed(0)}k`} label="Net payout (PKR)" />
          </div>
          <div className="small muted" style={{ margin: "4px 0 10px" }}>
            Adjustments are set before generation — delete this period's slips to change them.
          </div>
          <div className="card" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead><tr><th>Employee</th><th>Base</th><th>Attendance</th><th>OT</th><th>Gross</th><th>Deductions</th><th>Net</th><th></th></tr></thead>
                <tbody>
                  {payrolls.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <b>{p.employee?.fullName}</b>
                        <div className="small muted">{p.employee?.employeeCode} • {p.employee?.department}</div>
                      </td>
                      <td>{p.baseSalary?.toLocaleString()}</td>
                      <td>
                        {p.presentDays}d present
                        <div className="small muted">
                          {p.lateCount || 0} late · {p.absentDays || 0} absent
                          {p.unpaidLeaveDays ? ` · ${p.unpaidLeaveDays} unpaid leave` : ""}
                        </div>
                      </td>
                      <td>{p.overtimeHours}h</td>
                      <td>{p.grossSalary?.toLocaleString()}</td>
                      <td style={{ color: "var(--danger)" }}>
                        {p.totalDeductions ? `−${p.totalDeductions.toLocaleString()}` : "—"}
                        {p.adjustments?.length > 0 && (
                          <div className="small muted" style={{ color: "inherit" }}>
                            {p.adjustments.length} manual line{p.adjustments.length === 1 ? "" : "s"}
                          </div>
                        )}
                      </td>
                      <td><b style={{ color: "var(--success)" }}>{p.netSalary?.toLocaleString()}</b></td>
                      <td>
                        <a className="btn btn-sm btn-outline" href={p.pdfUrl} target="_blank" rel="noreferrer">
                          <Download size={13} /> PDF
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : preview.length === 0 ? (
        <EmptyState icon={Banknote} title="No active employees" hint="Add employees before generating payroll" />
      ) : (
        <>
          <div className="stat-grid">
            <StatCard icon={Banknote} color="#4f46e5" value={preview.length} label="Employees in this run" />
            <StatCard icon={Banknote} color="#7c3aed" value={preview.filter((p) => p.adjustments.length > 0).length} label="With manual adjustments" />
            <StatCard icon={Banknote} color="#0ea5e9" value={`${(worksheetNet / 1000).toFixed(0)}k`} label="Projected net payout (PKR)" />
          </div>
          <div className="card" style={{ padding: 0 }}>
            <div className="card-head" style={{ padding: "14px 16px 0" }}>
              <h3 className="card-title"><SlidersHorizontal size={15} /> Salary worksheet — {period}</h3>
              <span className="small muted">Attendance is final once you generate; adjustments are applied to each employee's slip</span>
            </div>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead><tr><th>Employee</th><th>Base</th><th>Attendance</th><th>Auto deductions</th><th>Manual</th><th>Net</th><th></th></tr></thead>
                <tbody>
                  {preview.map((p) => (
                    <tr key={p.employeeId}>
                      <td>
                        <b>{p.employee}</b>
                        <div className="small muted">{p.code} • {p.department || "No department"}</div>
                      </td>
                      <td>{p.base?.toLocaleString()}</td>
                      <td>
                        {p.presentDays}d present
                        <div className="small muted">
                          {p.lateCount} late · {p.absentDays} absent
                          {p.unpaidLeaveDays ? ` · ${p.unpaidLeaveDays} unpaid leave` : ""}
                        </div>
                      </td>
                      <td style={{ color: p.totalDeductions - p.manualDeductions ? "var(--danger)" : undefined }}>
                        {p.totalDeductions - p.manualDeductions
                          ? `−${fmt(p.totalDeductions - p.manualDeductions)}`
                          : "—"}
                      </td>
                      <td>
                        {p.manualDeductions ? (
                          <span style={{ color: "var(--danger)" }}>−{fmt(p.manualDeductions)}</span>
                        ) : p.manualEarnings ? (
                          <span style={{ color: "var(--success)" }}>+{fmt(p.manualEarnings)}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                        {p.adjustments.length > 0 && (
                          <div className="small muted">{p.adjustments.length} line{p.adjustments.length === 1 ? "" : "s"}</div>
                        )}
                      </td>
                      <td><b style={{ color: "var(--success)" }}>{fmt(p.net)}</b></td>
                      <td>
                        <button className="btn btn-sm btn-outline" onClick={() => openAdjust(p)}>
                          <SlidersHorizontal size={13} /> Adjust
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {editing && (
        <Modal title={`Adjust pay — ${editing.employee} (${period})`} onClose={() => setEditing(null)} size="large">
          <form onSubmit={saveAdjust}>
            <div className="small muted" style={{ marginBottom: 2 }}>
              {editing.code} • {editing.designation} · {editing.department || "No department"}
            </div>

            <div className="pay-tiles">
              <div className="pay-tile"><span>Present</span><b>{editing.presentDays}d</b></div>
              <div className="pay-tile"><span>Late</span><b>{editing.lateCount}</b></div>
              <div className="pay-tile"><span>Absent</span><b>{editing.absentDays}</b></div>
              <div className="pay-tile"><span>Unpaid leave</span><b>{editing.unpaidLeaveDays}</b></div>
              <div className="pay-tile"><span>Overtime</span><b>{editing.overtimeHours}h</b></div>
            </div>

            <div className="pay-section-title">Automatic deductions</div>
            {editing.autoDeductions.length === 0 ? (
              <div className="small muted" style={{ marginBottom: 14 }}>
                None for this period — the deduction policy in Working Time is set to zero, so only your manual lines apply.
              </div>
            ) : (
              <div className="pay-auto-lines">
                {editing.autoDeductions.map((c) => (
                  <div className="flex-between" key={c.label} style={{ fontSize: 13.5 }}>
                    <span className="muted">{c.label}</span>
                    <b style={{ color: "var(--danger)" }}>−{fmt(c.amount)} PKR</b>
                  </div>
                ))}
              </div>
            )}

            <div className="pay-section-title">Your adjustment lines</div>
            {rows.length === 0 ? (
              <div className="small muted" style={{ marginBottom: 10 }}>No manual lines yet — add one below.</div>
            ) : (
              <div className="pay-lines">
                <div className="pay-line-head">
                  <span>Type</span><span>Reason</span><span style={{ textAlign: "right" }}>Amount (PKR)</span><span />
                </div>
                {rows.map((row, index) => (
                  <div className="pay-line" key={index}>
                    <select
                      className="select"
                      value={row.type}
                      onChange={(e) => setRow(index, { type: e.target.value })}
                    >
                      <option value="deduction">Deduction</option>
                      <option value="earning">Earning</option>
                    </select>
                    <input
                      className="input"
                      maxLength={80}
                      placeholder="e.g. Late arrivals — October"
                      value={row.label}
                      onChange={(e) => setRow(index, { label: e.target.value })}
                    />
                    <input
                      className="input"
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Amount"
                      style={{ textAlign: "right" }}
                      value={row.amount}
                      onChange={(e) => setRow(index, { amount: e.target.value })}
                    />
                    <button type="button" className="icon-btn" onClick={() => removeRow(index)} title="Remove line" aria-label="Remove line">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={addRow}>
              <Plus size={14} /> Add line
            </button>

            <div className="pay-summary">
              <span className="muted">Base salary</span><b>{fmt(editing.base)} PKR</b>
              <span className="muted">Automatic deductions</span>
              <b style={{ color: autoDeductions ? "var(--danger)" : undefined }}>−{fmt(autoDeductions)} PKR</b>
              <span className="muted">Your deductions</span>
              <b style={{ color: sumBy(rows, "deduction") ? "var(--danger)" : undefined }}>−{fmt(sumBy(rows, "deduction"))} PKR</b>
              {sumBy(rows, "earning") > 0 && (
                <>
                  <span className="muted">Your earnings</span>
                  <b style={{ color: "var(--success)" }}>+{fmt(sumBy(rows, "earning"))} PKR</b>
                </>
              )}
              <span className="pay-summary-net">Net salary on this slip</span>
              <span className="pay-summary-net" style={{ color: previewNet < 0 ? "var(--danger)" : "var(--success)" }}>
                {fmt(previewNet)} PKR
              </span>
            </div>

            {previewNet < 0 && (
              <div className="alert alert-warn" style={{ marginTop: 10 }}>
                <AlertTriangle size={14} /> Deductions exceed the gross salary — payroll cannot be generated for this employee until they are reduced.
              </div>
            )}

            <div className="flex" style={{ justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving || previewNet < 0}>
                {saving ? "Saving..." : "Save adjustments"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
