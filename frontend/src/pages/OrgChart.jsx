import { useEffect, useMemo, useState } from "react";
import { Network, Users } from "lucide-react";
import api, { fetchAllEmployees } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";

const initials = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

const reportsOf = (childrenMap, employee) =>
  childrenMap.get(String(employee._id)) || [];

function PersonCard({ employee, lead = false, reportCount = 0 }) {
  return (
    <div className={`org-person${lead ? " is-lead" : ""}`}>
      <div className="org-avatar">{initials(employee.fullName)}</div>
      <div className="org-person-info">
        <div className="org-person-name">{employee.fullName}</div>
        <div className="org-person-role">
          {employee.designation || "—"} · {employee.department || "No department"}
        </div>
        <div className="org-person-meta">
          {employee.employeeCode}
          {reportCount > 0 ? ` · ${reportCount} direct report${reportCount === 1 ? "" : "s"}` : ""}
          {employee.user?.isActive === false ? " · inactive" : ""}
        </div>
      </div>
    </div>
  );
}

function ReportNode({ employee, childrenMap }) {
  const reports = reportsOf(childrenMap, employee);
  return (
    <div className="org-report-node">
      <PersonCard employee={employee} reportCount={reports.length} />
      {reports.length > 0 && (
        <div className="org-subreports">
          {reports.map((report) => (
            <ReportNode key={report._id} employee={report} childrenMap={childrenMap} />
          ))}
        </div>
      )}
    </div>
  );
}

function TeamBlock({ root, childrenMap }) {
  const reports = reportsOf(childrenMap, root);
  return (
    <div className="org-team">
      <div className="org-team-lead">
        <PersonCard employee={root} lead reportCount={reports.length} />
      </div>
      <div className="org-connector" aria-hidden="true" />
      <div className={`org-reports${reports.length > 1 ? " is-multi" : ""}`}>
        {reports.map((report) => (
          <ReportNode key={report._id} employee={report} childrenMap={childrenMap} />
        ))}
      </div>
    </div>
  );
}

export default function OrgChart() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let list = (await fetchAllEmployees(() => alive)) || [];
        // A manager's employee list only contains their team, so the manager's
        // own record is missing and their reports would show up as unmanaged.
        // Add it back when it is the reporting manager of one of those people.
        if (user.role === "manager") {
          const me = (await api.get("/api/employees/me"))?.employee;
          const leadsSomeone =
            me && list.some((e) => e.reportingManager?._id && String(e.reportingManager._id) === String(me._id));
          if (leadsSomeone && !list.some((e) => String(e._id) === String(me._id))) {
            list = [me, ...list];
          }
        }
        if (!alive) return;
        setEmployees(list);
      } catch (e) {
        if (alive) toastError(toast, e);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
    // A new employee or a changed reporting line bumps the shared revision.
    // Refetch quietly so the open chart updates without a page reload.
  }, [employeeRevision, user.role]);

  // Build parent → children from the populated reportingManager reference.
  const { roots, childrenMap } = useMemo(() => {
    const ids = new Set(employees.map((e) => String(e._id)));
    const map = new Map();
    for (const emp of employees) {
      const managerId = emp.reportingManager?._id ? String(emp.reportingManager._id) : null;
      // A manager outside the visible scope makes the employee a root here
      // rather than silently dropping them.
      if (!managerId || !ids.has(managerId) || managerId === String(emp._id)) continue;
      if (!map.has(managerId)) map.set(managerId, []);
      map.get(managerId).push(emp);
    }
    const rootList = employees.filter((emp) => {
      const managerId = emp.reportingManager?._id ? String(emp.reportingManager._id) : null;
      return !managerId || !ids.has(managerId) || managerId === String(emp._id);
    });
    for (const list of map.values()) list.sort((a, b) => a.fullName.localeCompare(b.fullName));
    rootList.sort((a, b) => a.fullName.localeCompare(b.fullName));
    return { roots: rootList, childrenMap: map };
  }, [employees]);

  const managerRoots = roots.filter((root) => reportsOf(childrenMap, root).length > 0);
  const soloRoots = roots.filter((root) => reportsOf(childrenMap, root).length === 0);

  if (loading) return <div className="page"><Spinner /></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Organization Chart</div>
          <div className="page-desc">
            {user.role === "manager"
              ? "Your team and direct reporting lines"
              : `${employees.length} people · reporting structure across departments`}
          </div>
        </div>
      </div>

      <div className="card org-card">
        <div className="card-head">
          <h3 className="card-title"><Network size={16} /> Reporting lines</h3>
          <span className="small muted">Based on each employee's reporting manager · named teams are on the Teams page</span>
        </div>

        {roots.length === 0 ? (
          <EmptyState icon={Users} title="No reporting lines" hint="Assign employees to a manager from Organization (admin only)" />
        ) : (
          <div className="org-content">
            {managerRoots.length > 0 && (
              <section className="org-section">
                <div className="org-section-head">
                  <div className="org-section-title">Managers &amp; direct reports</div>
                  <span className="org-count">
                    {managerRoots.length} manager group{managerRoots.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="org-team-list">
                  {managerRoots.map((root) => (
                    <TeamBlock key={root._id} root={root} childrenMap={childrenMap} />
                  ))}
                </div>
              </section>
            )}

            {soloRoots.length > 0 && (
              <section className="org-section">
                <div className="org-section-head">
                  <div className="org-section-title">No direct reports</div>
                  <span className="org-count">
                    {soloRoots.length} {soloRoots.length === 1 ? "person" : "people"}
                  </span>
                </div>
                <div className="org-people-grid">
                  {soloRoots.map((employee) => (
                    <PersonCard key={employee._id} employee={employee} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
