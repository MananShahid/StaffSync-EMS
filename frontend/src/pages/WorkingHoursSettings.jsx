import { useEffect, useState } from "react";
import { Clock, Save, Lock } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, Modal } from "../components/ui.jsx";

const hhmmPattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const WEEKDAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

const parseTime = (val) => {
  const s = String(val ?? "").trim();
  if (!hhmmPattern.test(s)) return null;
  return s;
};

const fmt = (t) => (t ? String(t).padStart(2, "0") : "");

export default function WorkingHoursSettings() {
  const { user } = useAuth();
  const { toast } = useData();

  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changes, setChanges] = useState(null);
  const [dirty, setDirty] = useState(false);

  const load = async () => {
    try {
      const d = await api.get("/api/working-hours");
      setPolicy(d.policy);
      setChanges({
        officeStartTime: d.policy.officeStartTime,
        officeEndTime: d.policy.officeEndTime,
        lateThresholdMinutes: d.policy.lateThresholdMinutes,
        standardHoursMinutes: d.policy.standardHoursMinutes,
        weekendDays: d.policy.weekendDays || [0, 6],
        annualLeaveDays: d.policy.annualLeaveDays ?? 20,
        sickLeaveDays: d.policy.sickLeaveDays ?? 10,
        casualLeaveDays: d.policy.casualLeaveDays ?? 8,
        latePenaltyAmount: d.policy.latePenaltyAmount ?? 0,
        absenceDeductionPercent: d.policy.absenceDeductionPercent ?? 0,
      });
    } catch (e) {
      toastError(toast, e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const NUMERIC_KEYS = [
    "lateThresholdMinutes",
    "standardHoursMinutes",
    "annualLeaveDays",
    "sickLeaveDays",
    "casualLeaveDays",
    "latePenaltyAmount",
    "absenceDeductionPercent",
  ];

  const set = (key, raw) => {
    const val = parseTime(raw);
    if (NUMERIC_KEYS.includes(key)) {
      const n = Math.floor(Number(raw));
      if (!Number.isInteger(n) || n < 0) return;
      setChanges((c) => ({ ...c, [key]: n }));
    } else if (val !== null) {
      setChanges((c) => ({ ...c, [key]: val }));
    }
    setDirty(true);
  };

  const toggleWeekend = (day) => {
    setChanges((c) => {
      const has = c.weekendDays.includes(day);
      const weekendDays = has
        ? c.weekendDays.filter((d) => d !== day)
        : [...c.weekendDays, day].sort((a, b) => a - b);
      return { ...c, weekendDays };
    });
    setDirty(true);
  };

  const isValid = () => {
    if (!changes) return false;
    if (!hhmmPattern.test(changes.officeStartTime)) return false;
    if (!hhmmPattern.test(changes.officeEndTime)) return false;
    const startM = +changes.officeStartTime.slice(0, 2) * 60 + +changes.officeStartTime.slice(3);
    const endM = +changes.officeEndTime.slice(0, 2) * 60 + +changes.officeEndTime.slice(3);
    if (endM === startM) return false;
    if (!(changes.lateThresholdMinutes >= 0 && changes.lateThresholdMinutes <= 480)) return false;
    if (!(changes.standardHoursMinutes >= 60 && changes.standardHoursMinutes <= 720)) return false;
    if (!Array.isArray(changes.weekendDays)) return false;
    if (changes.weekendDays.length < 1 || changes.weekendDays.length > 6) return false;
    for (const key of ["annualLeaveDays", "sickLeaveDays", "casualLeaveDays"]) {
      if (!(changes[key] >= 0 && changes[key] <= 365)) return false;
    }
    if (!(changes.latePenaltyAmount >= 0 && changes.latePenaltyAmount <= 1000000)) return false;
    if (!(changes.absenceDeductionPercent >= 0 && changes.absenceDeductionPercent <= 200))
      return false;
    return true;
  };

  const save = async () => {
    if (!isValid()) return;
    setSaving(true);
    try {
      const d = await api.put("/api/working-hours", changes);
      setPolicy(d.policy);
      setDirty(false);
      toast(d.message || "Working hours updated", "success");
    } catch (e) {
      toastError(toast, e);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="page"><Spinner /></div>;

  const officeStartM = +policy.officeStartTime.slice(0, 2) * 60 + +policy.officeStartTime.slice(3);
  const officeEndM = +policy.officeEndTime.slice(0, 2) * 60 + +policy.officeEndTime.slice(3);
  const spanHours = officeEndM > officeStartM
    ? (officeEndM - officeStartM) / 60
    : (24 * 60 - officeStartM + officeEndM) / 60;
  const standardHours = policy.standardHoursMinutes / 60;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Working Hours Policy</div>
          <div className="page-desc">
            Office hours, late threshold, working days, and salary deductions — HR and admin
          </div>
        </div>
        <div className="flex">
          <button
            className="btn btn-primary"
            onClick={save}
            disabled={saving || !dirty || !isValid()}
          >
            <Save size={16} /> {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-head">
          <h3 className="card-title"><Lock size={15} /> Managed by HR and admin</h3>
          <p className="muted small" style={{ margin: 0 }}>
            HR and administrators maintain these values. Employees can view them on the Working Time tab.
          </p>
        </div>

        <div className="form-grid">
          {/* Office hours */}
          <div>
            <label className="field-label">Office start time <span className="required">*</span></label>
            <input
              type="text"
              className="input"
              placeholder="HH:MM"
              value={changes.officeStartTime}
              onChange={(e) => set("officeStartTime", e.target.value)}
            />
            <div className="muted small mt-1">Staff are expected to be ready to work by this time.</div>
          </div>

          <div>
            <label className="field-label">Office end time <span className="required">*</span></label>
            <input
              type="text"
              className="input"
              placeholder="HH:MM"
              value={changes.officeEndTime}
              onChange={(e) => set("officeEndTime", e.target.value)}
            />
            <div className="muted small mt-1">Standard closing time of the office.</div>
          </div>

          <div className="form-note">
            Office hours: <b>{fmt(policy.officeStartTime.slice(0, 2))}:{fmt(policy.officeStartTime.slice(3))}</b>
            {" → "}
            <b>{fmt(policy.officeEndTime.slice(0, 2))}:{fmt(policy.officeEndTime.slice(3))}</b>
            {" — "}
            {spanHours.toFixed(1)}h span
          </div>

          {/* Late threshold */}
          <div>
            <label className="field-label">Late threshold (minutes) <span className="required">*</span></label>
            <input
              type="number"
              className="input"
              min={0}
              max={480}
              value={changes.lateThresholdMinutes}
              onChange={(e) => set("lateThresholdMinutes", e.target.value)}
            />
            <div className="muted small mt-1">
              Minutes after the office start time before a clock-in is marked late.
              {" "}e.g. start 09:00 + 15 min = late after 09:15.
            </div>
          </div>

          {/* Standard hours */}
          <div>
            <label className="field-label">Standard daily hours (minutes) <span className="required">*</span></label>
            <input
              type="number"
              className="input"
              min={60}
              max={720}
              value={changes.standardHoursMinutes}
              onChange={(e) => set("standardHoursMinutes", e.target.value)}
            />
            <div className="muted small mt-1">
              Paid daily working minutes. Anything beyond this is overtime.
              {" "}{standardHours.toFixed(1)}h = {policy.standardHoursMinutes} min.
            </div>
          </div>

          {/* Weekend days */}
          <div>
            <label className="field-label">Weekend days <span className="required">*</span></label>
            <div className="flex" style={{ flexWrap: "wrap", gap: 6 }}>
              {WEEKDAYS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  className={`btn btn-sm ${changes.weekendDays.includes(d.value) ? "btn-primary" : "btn-outline"}`}
                  onClick={() => toggleWeekend(d.value)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="muted small mt-1">
              Days excluded from working-day counts (leave, WFH). At least one and at most six.
            </div>
          </div>

          {/* Leave entitlements */}
          <div>
            <label className="field-label">Annual leave days / year</label>
            <input
              type="number"
              className="input"
              min={0}
              max={365}
              value={changes.annualLeaveDays}
              onChange={(e) => set("annualLeaveDays", e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">Sick leave days / year</label>
            <input
              type="number"
              className="input"
              min={0}
              max={365}
              value={changes.sickLeaveDays}
              onChange={(e) => set("sickLeaveDays", e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">Casual leave days / year</label>
            <input
              type="number"
              className="input"
              min={0}
              max={365}
              value={changes.casualLeaveDays}
              onChange={(e) => set("casualLeaveDays", e.target.value)}
            />
            <div className="muted small mt-1">
              Entitlements apply to balances created for new employees and new years; existing balances are kept.
            </div>
          </div>

          {/* Salary deductions */}
          <div>
            <label className="field-label">Late penalty (PKR per late arrival)</label>
            <input
              type="number"
              className="input"
              min={0}
              max={1000000}
              value={changes.latePenaltyAmount}
              onChange={(e) => set("latePenaltyAmount", e.target.value)}
            />
            <div className="muted small mt-1">
              Flat amount deducted for each clock-in marked late. 0 = no late deduction.
            </div>
          </div>

          <div>
            <label className="field-label">Absence deduction (% of daily salary)</label>
            <input
              type="number"
              className="input"
              min={0}
              max={200}
              value={changes.absenceDeductionPercent}
              onChange={(e) => set("absenceDeductionPercent", e.target.value)}
            />
            <div className="muted small mt-1">
              Share of one day's salary deducted for each working day with no attendance and no
              approved leave. 100 = one full day's pay. 0 = no absence deduction.
            </div>
          </div>

          <div className="form-note">
            Applied when payroll is generated: <b>{changes.latePenaltyAmount.toLocaleString()} PKR</b>{" "}
            per late arrival, <b>{changes.absenceDeductionPercent}%</b> of a day's salary per absence.
            Approved leave stays governed by its own paid/unpaid type.
          </div>
        </div>

        <div className="card mt-2" style={{ background: "var(--bg)", border: "1px dashed var(--border)" }}>
          <h4 className="small" style={{ margin: "12px 16px 8px" }}>Summary</h4>
          <div className="flex-between wh-summary" style={{ padding: "0 16px 12px" }}>
            <div>
              <div className="small muted">Office hours</div>
              <div className="fw-600">{fmt(changes.officeStartTime.slice(0,2))}:{fmt(changes.officeStartTime.slice(3))} — {fmt(changes.officeEndTime.slice(0,2))}:{fmt(changes.officeEndTime.slice(3))}</div>
            </div>
            <div>
              <div className="small muted">Late threshold</div>
              <div className="fw-600">{changes.lateThresholdMinutes} min past start</div>
            </div>
            <div>
              <div className="small muted">Standard day</div>
              <div className="fw-600">{changes.standardHoursMinutes / 60}h ({changes.standardHoursMinutes} min)</div>
            </div>
            <div>
              <div className="small muted">Weekend</div>
              <div className="fw-600">
                {WEEKDAYS.filter((d) => changes.weekendDays.includes(d.value)).map((d) => d.label).join(", ") || "None"}
              </div>
            </div>
            <div>
              <div className="small muted">Leave / year</div>
              <div className="fw-600">
                {changes.annualLeaveDays} annual · {changes.sickLeaveDays} sick · {changes.casualLeaveDays} casual
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
