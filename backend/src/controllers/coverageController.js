import { fail } from "../utils/helpers.js";
import Department from "../models/Department.js";
import Employee from "../models/Employee.js";
import Leave from "../models/Leave.js";
import Task from "../models/Task.js";
import { loadPolicy, isWorkingDay } from "../utils/policy.js";
import { managerScopeIds } from "../utils/access.js";

const ymd = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const addDays = (dateStr, days) => {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  return ymd(date);
};

const coversDate = (leave, date) => leave.fromDate <= date && leave.toDate >= date;

// GET /api/coverage?department=&startDate=YYYY-MM-DD&days=21
// Admin/HR see every department. Managers see only the employees assigned to
// them, grouped into whichever departments those employees belong to — the team
// is not limited to the manager's own department.
export const getCoverage = async (req, res) => {
  try {
    const today = ymd(new Date());
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.startDate || ""))
      ? String(req.query.startDate)
      : today;
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 21));
    const endDate = addDays(startDate, days - 1);
    const policy = await loadPolicy();

    const visibleFilter = { isActive: true };
    let managerScope = null;
    if (req.user.role === "manager") {
      const manager = await Employee.findById(req.user.employee).select("_id");
      if (!manager) return res.status(404).json({ message: "No employee profile linked" });
      managerScope = await managerScopeIds(req.user.employee);
      visibleFilter.name = {
        $in: await Employee.distinct("department", { _id: { $in: managerScope } }),
      };
    }

    const visibleDepartments = await Department.find(visibleFilter).sort({ name: 1 });
    const selectedDepartment = String(req.query.department || "").trim();
    const departments =
      req.user.role !== "manager" && selectedDepartment
        ? visibleDepartments.filter((d) => d.name === selectedDepartment)
        : visibleDepartments;

    if (!departments.length) {
      return res.json({
        range: { startDate, endDate, days, workingDays: 0 },
        departments: [],
        availableDepartments: visibleDepartments,
        rows: [],
        exposedTasks: [],
        summary: { gapDays: 0, affectedDepartments: 0, pendingRiskDays: 0, exposedTasks: 0 },
      });
    }

    const departmentNames = departments.map((d) => d.name);
    const employeeFilter = {
      department: { $in: departmentNames },
      status: { $ne: "resigned" },
    };
    // A manager's team spans departments, so the department grouping below only
    // covers the people actually assigned to them.
    if (managerScope) employeeFilter._id = { $in: managerScope };
    const employees = await Employee.find(employeeFilter).select(
      "fullName employeeCode department designation user"
    );

    // Only a manager sees a slice of a department, so only they need the real
    // department headcount to tell a partial slice from the whole department.
    const departmentSizes = managerScope
      ? new Map(
          (
            await Employee.aggregate([
              { $match: { department: { $in: departmentNames }, status: { $ne: "resigned" } } },
              { $group: { _id: "$department", count: { $sum: 1 } } },
            ])
          ).map((row) => [row._id, row.count])
        )
      : null;

    const employeeById = new Map(employees.map((e) => [String(e._id), e]));
    const employeeByUser = new Map(
      employees.filter((e) => e.user).map((e) => [String(e.user), e])
    );
    const employeesByDepartment = new Map();
    for (const employee of employees) {
      if (!employeesByDepartment.has(employee.department)) {
        employeesByDepartment.set(employee.department, []);
      }
      employeesByDepartment.get(employee.department).push(employee);
    }

    const leaves = await Leave.find({
      employee: { $in: employees.map((e) => e._id) },
      status: { $in: ["approved", "pending"] },
      fromDate: { $lte: endDate },
      toDate: { $gte: startDate },
    }).select("employee status fromDate toDate type reason");

    const leaveRows = leaves.map((leave) => ({
      employee: String(leave.employee),
      status: leave.status,
      fromDate: leave.fromDate,
      toDate: leave.toDate,
      type: leave.type,
      reason: leave.reason,
    }));

    const approvedLeaveByEmployee = new Map();
    for (const leave of leaveRows) {
      if (leave.status !== "approved") continue;
      if (!approvedLeaveByEmployee.has(leave.employee)) {
        approvedLeaveByEmployee.set(leave.employee, []);
      }
      approvedLeaveByEmployee.get(leave.employee).push(leave);
    }

    const rows = [];
    const summaryByDepartment = new Map(
      departments.map((d) => [
        d.name,
        { gapDays: 0, pendingRiskDays: 0, totalEmployees: (employeesByDepartment.get(d.name) || []).length },
      ])
    );
    let workingDays = 0;
    const gapDates = new Set();
    const affectedDepartments = new Set();

    for (let offset = 0; offset < days; offset++) {
      const date = addDays(startDate, offset);
      if (!isWorkingDay(date, policy.weekendDays)) continue;
      workingDays++;

      for (const department of departments) {
        const staff = employeesByDepartment.get(department.name) || [];
        if (!staff.length) continue;

        const staffIds = new Set(staff.map((e) => String(e._id)));
        const approvedIds = new Set();
        const pendingIds = new Set();

        for (const leave of leaveRows) {
          if (!staffIds.has(leave.employee) || !coversDate(leave, date)) continue;
          if (leave.status === "approved") approvedIds.add(leave.employee);
          else if (leave.status === "pending") pendingIds.add(leave.employee);
        }

        const pendingExtraIds = [...pendingIds].filter((id) => !approvedIds.has(id));
        const total = staff.length;
        const available = total - approvedIds.size;
        const projectedAvailable = Math.max(0, available - pendingExtraIds.length);
        const minimumCoverage = Math.max(
          0,
          Math.min(100, Number(department.minimumCoverage ?? 60))
        );
        const proportionalRequired = Math.max(1, Math.ceil((total * minimumCoverage) / 100));
        // A percentage floor applied to a manager's slice would demand 100%
        // attendance from a one-person team and flag every absence. When the
        // slice is smaller than the department, the rest of the department meets
        // the floor, so the slice is never required to be fully staffed.
        const partialTeam =
          Boolean(departmentSizes) && total < (departmentSizes.get(department.name) ?? total);
        const minimumRequired = partialTeam
          ? Math.min(proportionalRequired, total - 1)
          : proportionalRequired;
        const gap = available < minimumRequired;
        const projectedGap = projectedAvailable < minimumRequired;
        const status = gap ? "gap" : projectedGap ? "at-risk" : "covered";

        const summary = summaryByDepartment.get(department.name);
        if (gap) {
          summary.gapDays += 1;
          gapDates.add(date);
          affectedDepartments.add(department.name);
        } else if (projectedGap) {
          summary.pendingRiskDays += 1;
        }

        rows.push({
          date,
          department: department.name,
          departmentId: department._id,
          totalEmployees: total,
          partialTeam,
          onLeave: approvedIds.size,
          available,
          minimumCoverage,
          minimumRequired,
          pendingRequests: pendingExtraIds.length,
          projectedAvailable,
          gap,
          projectedGap,
          status,
          peopleAway: [...approvedIds].map((id) => {
            const employee = employeeById.get(id);
            return {
              name: employee?.fullName || "Employee",
              employeeCode: employee?.employeeCode || "",
              designation: employee?.designation || "",
            };
          }),
          pendingPeople: pendingExtraIds.map((id) => {
            const employee = employeeById.get(id);
            return {
              name: employee?.fullName || "Employee",
              employeeCode: employee?.employeeCode || "",
              designation: employee?.designation || "",
            };
          }),
        });
      }
    }

    const exposedTasks = [];
    const employeeUserIds = employees.filter((e) => e.user).map((e) => e.user);
    const tasks = await Task.find({
      assignedTo: { $in: employeeUserIds },
      status: { $ne: "completed" },
      dueDate: { $ne: null, $gte: new Date(`${startDate}T00:00:00`), $lte: new Date(`${endDate}T23:59:59.999`) },
    }).select("title priority status dueDate assignedTo");

    for (const task of tasks) {
      const employee = employeeByUser.get(String(task.assignedTo));
      if (!employee) continue;
      const dueDate = ymd(new Date(task.dueDate));
      const onLeave = (approvedLeaveByEmployee.get(String(employee._id)) || []).some((leave) =>
        coversDate(leave, dueDate)
      );
      if (!onLeave) continue;
      exposedTasks.push({
        _id: task._id,
        title: task.title,
        priority: task.priority,
        status: task.status,
        dueDate,
        employee: employee.fullName,
        employeeCode: employee.employeeCode,
        department: employee.department,
      });
    }

    res.json({
      range: { startDate, endDate, days, workingDays },
      departments: departments.map((department) => ({
        _id: department._id,
        name: department.name,
        minimumCoverage: Number(department.minimumCoverage ?? 60),
        ...summaryByDepartment.get(department.name),
      })),
      availableDepartments: visibleDepartments.map((d) => ({
        _id: d._id,
        name: d.name,
        minimumCoverage: Number(d.minimumCoverage ?? 60),
      })),
      rows,
      exposedTasks: exposedTasks.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      summary: {
        gapDays: gapDates.size,
        affectedDepartments: affectedDepartments.size,
        pendingRiskDays: rows.filter((row) => row.projectedGap).length,
        exposedTasks: exposedTasks.length,
      },
    });
  } catch (err) {
    fail(res, err);
  }
};
