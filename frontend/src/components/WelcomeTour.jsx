import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, CalendarCheck, CalendarDays, Banknote, ClipboardList,
  MessageSquare, TrendingUp, UserCircle, PartyPopper, ArrowRight, ArrowLeft, X, Clock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

// Tour stops mirror the sidebar for the signed-in role.
const stepsFor = (role) => {
  const employee = role === "employee";
  // Only admin and manager hand out work; everyone with an employee record
  // (employee, HR, manager) also keeps a queue of their own.
  const canAssignWork = role === "admin" || role === "manager";
  const hasOwnTasks = role !== "admin";
  // Leave approvals only reach HR and admin; managers file their own leave.
  const leaveApprover = role === "admin" || role === "hr";
  // Payroll generation is HR/admin only; managers read their own pay slips.
  const runsPayroll = role === "admin" || role === "hr";
  return [
    {
      icon: LayoutDashboard, path: "/app", title: "Dashboard",
      body: "Your home screen: leave balance, pay slip, pending work and company analytics at a glance.",
    },
    {
      icon: Clock, path: "/app/working-time", title: "Working Time",
      body: "Your live hours for today with a running timer — clock in and out from here.",
    },
    {
      icon: CalendarCheck,
      path: employee ? "/app/my-attendance" : "/app/attendance",
      title: employee ? "My Attendance" : "Attendance",
      body: employee
        ? "Every clock-in and clock-out you've made, with lateness and overtime worked out for you."
        : "Company-wide daily attendance — who is in, who is late and who is absent.",
    },
    {
      icon: CalendarDays,
      path: leaveApprover ? "/app/leaves" : "/app/my-leaves",
      title: leaveApprover ? "Leave Approvals" : "My Leaves",
      body: leaveApprover
        ? "Review leave requests and approve or reject them with a note."
        : "Apply for leave and track what is approved, rejected or still waiting.",
    },
    {
      icon: Banknote,
      path: runsPayroll ? "/app/payroll" : "/app/my-payslips",
      title: runsPayroll ? "Payroll" : "My Pay Slips",
      body: runsPayroll
        ? "Generate monthly payroll and review every employee's pay slip."
        : "Download the pay slip for any month, with allowances and deductions broken down.",
    },
    ...(canAssignWork
      ? [{
          icon: ClipboardList, path: "/app/assignments", title: "Work Assignments",
          body: "Hand out work, set priority and due dates, and follow progress.",
        }]
      : []),
    ...(hasOwnTasks
      ? [{
          icon: ClipboardList, path: "/app/my-tasks", title: "My Tasks",
          body: "Work assigned to you — update progress and submit it for review.",
        }]
      : []),
    {
      icon: MessageSquare, path: "/app/chat", title: "Chat",
      body: "Message colleagues directly or use the general channel — unread conversations show a badge here.",
    },
    {
      icon: TrendingUp, path: "/app/progress", title: "Progress Reports",
      body: "Generate a monthly summary of attendance, tasks and payroll, and share it with your manager.",
    },
    {
      icon: UserCircle, path: "/app/profile", title: "My Profile",
      body: "Keep your details current and change the temporary password you were given here.",
    },
  ];
};

export default function WelcomeTour() {
  const { user, completeTour } = useAuth();
  const navigate = useNavigate();
  const [phase, setPhase] = useState("welcome"); // welcome | tour
  const [index, setIndex] = useState(0);

  const steps = stepsFor(user?.role);
  const step = steps[index];

  // Spotlight the matching sidebar item while its step is showing.
  useEffect(() => {
    if (phase !== "tour" || !step) return undefined;
    const el = document.querySelector(`.nav-list a[href="${step.path}"]`);
    if (!el) return undefined;
    el.classList.add("tour-highlight");
    el.scrollIntoView({ block: "nearest" });
    return () => el.classList.remove("tour-highlight");
  }, [phase, step]);

  if (!user) return null;

  const start = () => {
    setIndex(0);
    setPhase("tour");
    navigate(steps[0].path);
  };

  const go = (next) => {
    if (next < 0) return;
    if (next >= steps.length) return completeTour();
    setIndex(next);
    navigate(steps[next].path);
  };

  const firstName = user.name?.split(" ")[0] || "there";

  /* ── Welcome popup ── */
  if (phase === "welcome") {
    return (
      <div className="tour-overlay">
        <div className="tour-card tour-welcome" role="dialog" aria-modal="true" aria-label="Welcome to StaffSync">
          <div className="tour-welcome-badge"><PartyPopper size={26} /></div>
          <h2>Welcome to StaffSync, {firstName}! 👋</h2>
          <p className="tour-body">
            Your account is ready. Take a one-minute tour to see where everything lives —
            attendance, leave, pay slips, tasks and more.
          </p>
          <button className="btn btn-primary btn-lg btn-block" onClick={start}>
            Start tour <ArrowRight size={17} />
          </button>
          <button className="tour-skip" onClick={completeTour}>Maybe later</button>
        </div>
      </div>
    );
  }

  /* ── Tour steps (floating card, page stays visible) ── */
  return (
    <div className="tour-card tour-float" role="dialog" aria-label="Product tour">
      <div className="tour-head">
        <div className="tour-icon"><step.icon size={18} /></div>
        <div>
          <div className="tour-step-title">{step.title}</div>
          <div className="tour-count">Step {index + 1} of {steps.length}</div>
        </div>
        <button className="icon-btn tour-close" onClick={completeTour} aria-label="End tour"><X size={15} /></button>
      </div>

      <div className="tour-bar"><span style={{ width: `${((index + 1) / steps.length) * 100}%` }} /></div>
      <p className="tour-body">{step.body}</p>
      <div className="tour-hint">Look for <b>{step.title}</b> in the sidebar — it's highlighted right now.</div>

      <div className="tour-actions">
        <button className="btn btn-outline" onClick={() => go(index - 1)} disabled={index === 0}>
          <ArrowLeft size={15} /> Back
        </button>
        <button className="btn btn-primary" onClick={() => go(index + 1)}>
          {index === steps.length - 1 ? "Finish" : "Next"} <ArrowRight size={15} />
        </button>
      </div>
      <button className="tour-skip" onClick={completeTour}>Skip tour</button>
    </div>
  );
}
