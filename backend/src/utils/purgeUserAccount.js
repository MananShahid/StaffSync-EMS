import Employee from "../models/Employee.js";
import Attendance from "../models/Attendance.js";
import AttendanceRequest from "../models/AttendanceRequest.js";
import WfhRequest from "../models/WfhRequest.js";
import Leave from "../models/Leave.js";
import LeaveBalance from "../models/LeaveBalance.js";
import Payroll from "../models/Payroll.js";
import ProgressReport from "../models/ProgressReport.js";
import AppraisalRequest from "../models/AppraisalRequest.js";
import Complaint from "../models/Complaint.js";
import Asset from "../models/Asset.js";
import Team from "../models/Team.js";
import Candidate from "../models/Candidate.js";
import Task from "../models/Task.js";
import TaskUpdate from "../models/TaskUpdate.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import { removePayslipFile, removeUploadFile } from "./files.js";

// Removes everything that belongs to one employee record: their own history,
// their place in teams and reporting lines, and any open asset assignments.
// The Employee document itself is left to the caller.
export const purgeEmployeeData = async (employeeId) => {
  const empId = employeeId;

  // Hand back anything they still hold so it returns to the inventory.
  const openAssignments = await Asset.find({
    assignments: { $elemMatch: { employee: empId, returnedAt: null } },
  });
  for (const asset of openAssignments) {
    let released = false;
    asset.assignments.forEach((a) => {
      if (String(a.employee) === String(empId) && !a.returnedAt) {
        a.returnedAt = new Date();
        released = true;
      }
    });
    if (released && !asset.assignments.some((a) => !a.returnedAt)) asset.status = "available";
    await asset.save();
  }

  // A team cannot exist without its lead, so teams they led go with them;
  // elsewhere they are simply taken off the member list.
  await Team.deleteMany({ lead: empId });
  await Team.updateMany({ members: empId }, { $pull: { members: empId } });

  // Clear links other records point at them with.
  await Employee.updateMany({ reportingManager: empId }, { $unset: { reportingManager: 1 } });
  await Candidate.updateMany({ hiredEmployee: empId }, { $unset: { hiredEmployee: 1, hiredAt: 1 } });

  await Promise.all([
    Attendance.deleteMany({ employee: empId }),
    AttendanceRequest.deleteMany({ employee: empId }),
    WfhRequest.deleteMany({ employee: empId }),
    Leave.deleteMany({ employee: empId }),
    LeaveBalance.deleteMany({ employee: empId }),
    Payroll.deleteMany({ employee: empId }),
    ProgressReport.deleteMany({ employee: empId }),
    AppraisalRequest.deleteMany({ employee: empId }),
    Complaint.deleteMany({ employee: empId }),
  ]);
};

// Deletes a staff login completely: the account, the employee record and
// everything attached to it. Work the user handed out to other people is kept
// and re-attributed to the admin performing the deletion, because a task needs
// an assigner.
export const purgeUserAccount = async (userId, { actorId } = {}) => {
  const uid = userId;

  const employee = await Employee.findOne({ user: uid });
  if (employee) {
    // Remove the files that belong to this record: photo, CV and any uploaded
    // documents would otherwise stay publicly readable forever.
    removeUploadFile(employee.profilePhoto?.url);
    removeUploadFile(employee.cv?.url);
    for (const doc of employee.documents || []) removeUploadFile(doc.url);

    const slips = await Payroll.find({ employee: employee._id }).select("pdfFile pdfUrl");
    for (const slip of slips) removePayslipFile(slip);

    await purgeEmployeeData(employee._id);
    await Employee.deleteOne({ _id: employee._id });
  }

  // Work assigned to this person goes with them.
  const myTasks = await Task.find({ assignedTo: uid }).select("_id");
  const taskIds = myTasks.map((t) => t._id);
  if (taskIds.length) {
    await TaskUpdate.deleteMany({ task: { $in: taskIds } });
    await Task.deleteMany({ _id: { $in: taskIds } });
  }

  await TaskUpdate.deleteMany({ user: uid });
  if (actorId) {
    await Task.updateMany({ assignedBy: uid }, { $set: { assignedBy: actorId } });
    await Task.updateMany({ reviewedBy: uid }, { $set: { reviewedBy: actorId } });
  }

  // Chat, notifications and the account itself.
  await Message.deleteMany({ sender: uid });
  await Message.updateMany({ readBy: uid }, { $pull: { readBy: uid } });
  await Notification.deleteMany({ recipient: uid });

  return { employeeRemoved: Boolean(employee) };
};
