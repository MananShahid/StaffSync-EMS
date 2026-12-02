import LeaveBalance from "../models/LeaveBalance.js";
import { loadPolicy } from "./policy.js";

export const leaveYear = () => new Date().getFullYear();

/** Create the employee's balance for the year from the current policy. */
export const getBalance = async (employeeId, year = leaveYear()) => {
  const existing = await LeaveBalance.findOne({ employee: employeeId, year });
  if (existing) return existing;

  const policy = await loadPolicy();
  return LeaveBalance.create({
    employee: employeeId,
    year,
    annual: policy.annualLeaveDays,
    sick: policy.sickLeaveDays,
    casual: policy.casualLeaveDays,
    unpaid: 0,
  });
};

/**
 * Attach each populated leave's employee a `leaveBalances` snapshot so the
 * approval UI keeps its balance panel without embedding balances on Employee.
 */
export const attachBalances = async (leaves) => {
  const ids = [...new Set(leaves.map((l) => l.employee?._id).filter(Boolean).map(String))];
  if (!ids.length) return leaves;

  const balances = await LeaveBalance.find({ employee: { $in: ids }, year: leaveYear() }).lean();
  const byEmployee = new Map(balances.map((b) => [String(b.employee), b]));

  for (const leave of leaves) {
    if (!leave.employee) continue;
    const b = byEmployee.get(String(leave.employee._id));
    if (b) {
      leave.employee.leaveBalances = {
        annual: b.annual,
        sick: b.sick,
        casual: b.casual,
        unpaid: b.unpaid,
      };
    }
  }
  return leaves;
};
