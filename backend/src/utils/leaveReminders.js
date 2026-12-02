import Leave from "../models/Leave.js";
import User from "../models/User.js";
import { notify, sendEmail } from "./helpers.js";

const REMINDER_WINDOW_DAYS = 2;

const localDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/**
 * Notify every active HR user once when a pending request is within two days
 * of its leave start date. The leave date is the decision deadline: after it
 * passes the request is no longer actionable.
 */
export async function sendLeaveDeadlineReminders() {
  const today = localDateKey();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + REMINDER_WINDOW_DAYS);
  const cutoff = localDateKey(cutoffDate);

  const leaves = await Leave.find({
    status: "pending",
    fromDate: { $gte: today, $lte: cutoff },
    reminderSentAt: null,
  }).populate("employee", "fullName employeeCode user");

  if (!leaves.length) return 0;

  const hrs = await User.find({ role: "hr", isActive: true }).select("_id email name");
  if (!hrs.length) return 0;

  let reminded = 0;

  for (const leave of leaves) {
    const employee = leave.employee;
    if (!employee) continue;

    // Don't remind an HR user about their own request.
    const recipients = hrs.filter((hr) => String(hr._id) !== String(employee.user));
    if (!recipients.length) continue;

    for (const hr of recipients) {
      await notify(
        hr._id,
        "Leave request needs attention",
        `${employee.fullName}'s ${leave.type} leave starts ${leave.fromDate} (${leave.days} day${leave.days === 1 ? "" : "s"}). Please decide before the start date.`,
        "leave",
        "/app/leaves"
      );
      await sendEmail("leaveReminder", hr.email, employee, leave);
    }

    leave.reminderSentAt = new Date();
    await leave.save();
    reminded += 1;
  }

  return reminded;
}
