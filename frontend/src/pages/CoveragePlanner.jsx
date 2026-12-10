import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  RefreshCw,
  Users,
} from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState, StatCard } from "../components/ui.jsx";

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const fmtDate = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : "—";

const coverageBadge = (row) => {
  if (row.gap) return { label: "Coverage gap", cls: "badge-danger" };
  if (row.projectedGap) return { label: "Pending risk", cls: "badge-warning" };
  return { label: "Covered", cls: "badge-success" };
};

export default function CoveragePlanner() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const { toast, employeeRevision } = useData();
  const [department, setDepartment] = useState("");
  const [startDate, setStartDate] = useState(localDate());
  const [days, setDays] = useState(21);
  const [showAll, setShowAll] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams({ startDate, days: String(days) });
    if (department) params.set("department", department);
    api
      .get(`/api/coverage?${params.toString()}`)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) toastError(toast, e);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [department, startDate, days, toast, employeeRevision]);

  const rows = showAll
    ? data?.rows || []
    : (data?.rows || []).filter((row) => row.gap || row.projectedGap);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Coverage Planner</div>
          <div className="page-desc">
            Spot staffing gaps, simulate pending leave and see which deadlines are exposed
          </div>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => setStartDate(localDate())}
          title="Reset the planner to today"
        >
          <RefreshCw size={15} /> Today
        </button>
      </div>

      <div className="card">
        <div className="form-row">
          <div className="field">
            <label className="label">Department</label>
            <select
              className="select"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="">All departments</option>
              {(data?.availableDepartments || []).map((d) => (
                <option key={d._id} value={d.name}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">Start date</label>
            <input
              className="input"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label">Planning window</label>
            <select className="select" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={14}>Next 14 days</option>
              <option value={21}>Next 21 days</option>
              <option value={30}>Next 30 days</option>
              <option value={60}>Next 60 days</option>
            </select>
          </div>
        </div>
        <div className="small muted">
          Coverage is calculated on working days only. Pending leave is shown as a projected risk,
          not as an approved absence.
          {isManager && (
            <>
              {" "}A team that is only part of a department is measured on what that slice has to keep
              in: the rest of the department already meets the floor, so a required count of 0 means
              a single absence is not treated as a gap.
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="spinner-wrap"><Spinner /></div>
      ) : !data ? (
        <EmptyState icon={CalendarRange} title="Planner unavailable" hint="Try refreshing the page" />
      ) : (
        <>
          <div className="stat-grid">
            <StatCard
              icon={AlertTriangle}
              color="#dc2626"
              value={data.summary.gapDays}
              label="Coverage gaps"
            />
            <StatCard
              icon={Users}
              color="#d97706"
              value={data.summary.affectedDepartments}
              label="Departments affected"
            />
            <StatCard
              icon={CalendarDays}
              color="#2563eb"
              value={data.summary.pendingRiskDays}
              label="Pending leave risks"
            />
            <StatCard
              icon={ClipboardList}
              color="#7c3aed"
              value={data.summary.exposedTasks}
              label="Exposed deadlines"
            />
          </div>

          <div className="card mt-2" style={{ padding: 0 }}>
            <div className="flex-between" style={{ padding: "16px 20px" }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>
                  <CalendarRange size={17} /> Staffing timeline
                </h3>
                <div className="small muted">
                  {data.range.startDate} → {data.range.endDate} · {data.range.workingDays} working days
                </div>
              </div>
              <label className="flex small muted" style={{ gap: 7, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showAll}
                  onChange={(e) => setShowAll(e.target.checked)}
                />
                Show all working days
              </label>
            </div>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Department</th>
                    <th>Available</th>
                    <th>Required</th>
                    <th>Approved leave</th>
                    <th>Pending impact</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          icon={CalendarRange}
                          title="No coverage gaps in this window"
                          hint="Every working day meets its department's minimum coverage"
                        />
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const badge = coverageBadge(row);
                      return (
                        <tr key={`${row.date}-${row.department}`}>
                          <td className="small">{fmtDate(row.date)}</td>
                          <td><b>{row.department}</b></td>
                          <td>
                            <b>{row.available}</b> / {row.totalEmployees}
                          </td>
                          <td className="small">
                            {row.minimumRequired} ({row.minimumCoverage}%)
                            {row.partialTeam && (
                              <div className="small muted">
                                rest of {row.department} covers the floor
                              </div>
                            )}
                          </td>
                          <td className="small">
                            {row.peopleAway.length
                              ? row.peopleAway.map((p) => p.name).join(", ")
                              : "—"}
                          </td>
                          <td className="small">
                            {row.pendingRequests
                              ? `${row.pendingRequests} pending → ${row.projectedAvailable} available`
                              : "—"}
                          </td>
                          <td><span className={`badge ${badge.cls}`}>{badge.label}</span></td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card mt-2" style={{ padding: 0 }}>
            <div style={{ padding: "16px 20px" }}>
              <h3 className="card-title" style={{ margin: 0 }}>
                <ClipboardList size={17} /> Deadlines exposed by approved leave
              </h3>
              <div className="small muted">
                Tasks due while their assignee has approved leave
              </div>
            </div>
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr><th>Task</th><th>Assignee</th><th>Department</th><th>Due</th><th>Priority</th></tr>
                </thead>
                <tbody>
                  {data.exposedTasks.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState
                          icon={ClipboardList}
                          title="No exposed deadlines"
                          hint="No open task is due while its assignee is on approved leave"
                        />
                      </td>
                    </tr>
                  ) : (
                    data.exposedTasks.map((task) => (
                      <tr key={task._id}>
                        <td><b>{task.title}</b></td>
                        <td>{task.employee} <span className="small muted">{task.employeeCode}</span></td>
                        <td>{task.department}</td>
                        <td className="small">{fmtDate(task.dueDate)}</td>
                        <td><span className={`badge ${task.priority === "urgent" || task.priority === "high" ? "badge-danger" : "badge-muted"}`}>{task.priority}</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
