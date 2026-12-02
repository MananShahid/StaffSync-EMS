import Employee from "../models/Employee.js";
import User from "../models/User.js";

// Admin and HR operate organization-wide; managers only see the employees
// assigned to them.
export const isOrgWide = (role) => role === "admin" || role === "hr";

/**
 * The one definition of a manager's team: the employees an admin assigned to
 * them. Assignment is department-agnostic, so this — not the manager's
 * department — is the single source of their scope. Queries spread it into
 * their own filter; callers that only need ids use managerScopeIds.
 */
export const managerTeamFilter = (managerEmployeeId) => ({ reportingManager: managerEmployeeId });

/**
 * Employee ids of a manager's team. Used by employee, attendance, leave,
 * appraisal, progress and coverage queries so the restriction is enforced in
 * the database, not just hidden in the UI. The manager's own record is covered
 * separately by canAccessEmployee below.
 */
export async function managerScopeIds(managerEmployeeId) {
  if (!managerEmployeeId) return [];
  const rows = await Employee.find(managerTeamFilter(managerEmployeeId)).select("_id");
  return rows.map((r) => r._id);
}

/** Can this signed-in user read/manage this employee record? */
export async function canAccessEmployee(user, employeeId) {
  if (!user) return false;
  if (isOrgWide(user.role)) return true;
  if (!user.employee) return false;
  if (String(employeeId) === String(user.employee)) return true;
  if (user.role !== "manager") return false;
  const ids = await managerScopeIds(user.employee);
  return ids.some((id) => String(id) === String(employeeId));
}

/**
 * Single-level approval routing for a request raised by `role`:
 *   employee → their reporting manager (HR when no manager is assigned)
 *   manager  → HR
 *   HR       → admin
 *   admin    → admin (another admin decides; never self)
 */
export function routeForRole(role) {
  if (role === "employee") return "manager";
  if (role === "manager") return "hr";
  return "admin";
}

/** Resolve the route plus the one approving user (manager route is personal). */
export async function resolveApproval(employee, requesterRole, requesterUserId) {
  let route = routeForRole(requesterRole);
  let approverUser = null;

  if (route === "manager") {
    const manager = employee?.reportingManager
      ? await Employee.findById(employee.reportingManager).select("user")
      : null;
    if (manager?.user) approverUser = manager.user;
    else route = "hr"; // no reporting line → HR steps in
  }

  // An admin's own request needs a second admin; with only one admin on the
  // system it falls to HR instead of becoming unapprovable.
  if (route === "admin" && requesterUserId) {
    const otherAdmins = await User.countDocuments({
      role: "admin",
      isActive: true,
      _id: { $ne: requesterUserId },
    });
    if (!otherAdmins) route = "hr";
  }

  return { route, approverUser };
}

/**
 * The active account of an employee's reporting manager, or null. Used by the
 * two-stage leave/WFH flow: stage 1 goes to this person, stage 2 to HR/admin.
 */
export async function reportingManagerUser(employee) {
  if (!employee?.reportingManager) return null;
  const manager = await Employee.findById(employee.reportingManager).select("user");
  if (!manager?.user) return null;
  return User.findOne({ _id: manager.user, isActive: true }).select("_id name email role");
}

/** Employee ids for active HR users, optionally excluding one user. */
export async function hrEmployeeIds({ excludeUserId } = {}) {
  const filter = { role: "hr", isActive: true };
  if (excludeUserId) filter._id = { $ne: excludeUserId };
  const users = await User.find(filter).select("employee");
  return users.map((u) => u.employee).filter(Boolean);
}

/** Active users who should receive a request for a given route. */
export async function approverUsersFor(route, { excludeUserId } = {}) {
  const filter = { role: route, isActive: true };
  if (excludeUserId) filter._id = { $ne: excludeUserId };
  return User.find(filter).select("_id email name");
}
