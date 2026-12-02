import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Layout from "./components/Layout.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { Spinner } from "./components/ui.jsx";

// Pages are split into their own chunks: the first paint should not wait for
// payroll, recruitment and chat code that a visitor may never open.
const Landing = lazy(() => import("./pages/Landing.jsx"));
const About = lazy(() => import("./pages/About.jsx"));
const Contact = lazy(() => import("./pages/Contact.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const ForcePasswordChange = lazy(() => import("./pages/ForcePasswordChange.jsx"));

const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const Employees = lazy(() => import("./pages/Employees.jsx"));
const Attendance = lazy(() => import("./pages/Attendance.jsx"));
const MyAttendance = lazy(() => import("./pages/MyAttendance.jsx"));
const WorkingTime = lazy(() => import("./pages/WorkingTime.jsx"));
const LeaveApprovals = lazy(() => import("./pages/LeaveApprovals.jsx"));
const CoveragePlanner = lazy(() => import("./pages/CoveragePlanner.jsx"));
const WfhApprovals = lazy(() => import("./pages/WfhApprovals.jsx"));
const MyLeaves = lazy(() => import("./pages/MyLeaves.jsx"));
const Payroll = lazy(() => import("./pages/Payroll.jsx"));
const MyPaySlips = lazy(() => import("./pages/MyPaySlips.jsx"));
const Notifications = lazy(() => import("./pages/Notifications.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const AdminProfile = lazy(() => import("./pages/AdminProfile.jsx"));
const UserAccounts = lazy(() => import("./pages/UserAccounts.jsx"));
const Administrators = lazy(() => import("./pages/Administrators.jsx"));
const Assets = lazy(() => import("./pages/Assets.jsx"));
const AuditLogs = lazy(() => import("./pages/AuditLogs.jsx"));
const EmailOutbox = lazy(() => import("./pages/EmailOutbox.jsx"));
const Tasks = lazy(() => import("./pages/Tasks.jsx"));
const MyTasks = lazy(() => import("./pages/MyTasks.jsx"));
const Chat = lazy(() => import("./pages/Chat.jsx"));
const ProgressReport = lazy(() => import("./pages/ProgressReport.jsx"));
const Complaints = lazy(() => import("./pages/Complaints.jsx"));
const Appraisals = lazy(() => import("./pages/Appraisals.jsx"));
const Teams = lazy(() => import("./pages/Teams.jsx"));
const WorkingHoursSettings = lazy(() => import("./pages/WorkingHoursSettings.jsx"));
const Organization = lazy(() => import("./pages/Organization.jsx"));
const OrgChart = lazy(() => import("./pages/OrgChart.jsx"));
const Recruitment = lazy(() => import("./pages/Recruitment.jsx"));

const Protected = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="spinner-wrap"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  // A session opened with an admin-issued temporary password sees only this
  // screen; the API refuses everything else until the password is replaced.
  if (user.mustChangePassword) return <ForcePasswordChange />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return children;
};

// Admin accounts are executive accounts, not employee records, so they get a
// dedicated profile view. HR, managers and employees keep the employee profile.
const ProfilePage = () => {
  const { user } = useAuth();
  return user?.role === "admin" ? <AdminProfile /> : <Profile />;
};

const GuestOnly = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="spinner-wrap"><Spinner /></div>;
  if (user) return <Navigate to="/app" replace />;
  return children;
};

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div className="spinner-wrap"><Spinner /></div>}>
        <Routes>
          {/* ── Public site ── */}
          <Route index element={<Landing />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />

          {/* ── Auth pages (guests only) ── */}
          <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
          <Route path="reset-password" element={<GuestOnly><ResetPassword /></GuestOnly>} />

          {/* ── Authenticated workspace ── */}
          <Route path="app" element={<Protected><Layout /></Protected>}>
            <Route index element={<Dashboard />} />
            <Route path="employees" element={<Protected roles={["admin", "hr", "manager"]}><Employees /></Protected>} />
            <Route path="org-chart" element={<Protected roles={["admin", "hr", "manager"]}><OrgChart /></Protected>} />
            <Route path="recruitment" element={<Protected roles={["admin", "hr"]}><Recruitment /></Protected>} />
            <Route path="attendance" element={<Protected roles={["admin", "hr", "manager"]}><Attendance /></Protected>} />
            <Route path="my-attendance" element={<Protected roles={["employee", "hr", "manager"]}><MyAttendance /></Protected>} />
            <Route path="working-time" element={<WorkingTime />} />
            <Route path="leaves" element={<Protected roles={["admin", "hr", "manager"]}><LeaveApprovals /></Protected>} />
            <Route path="coverage" element={<Protected roles={["admin", "hr", "manager"]}><CoveragePlanner /></Protected>} />
            <Route path="wfh-approvals" element={<Protected roles={["admin", "hr", "manager"]}><WfhApprovals /></Protected>} />
            <Route path="my-leaves" element={<Protected roles={["employee", "hr", "manager"]}><MyLeaves /></Protected>} />
            <Route path="payroll" element={<Protected roles={["admin", "hr"]}><Payroll /></Protected>} />
            <Route path="my-payslips" element={<MyPaySlips />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="admin/users" element={<Protected roles={["admin"]}><UserAccounts /></Protected>} />
            {/* The page itself redirects regular admins; only the super admin sees
                or manages the separate administrator roster. */}
            <Route path="admin/administrators" element={<Protected roles={["admin"]}><Administrators /></Protected>} />
            <Route path="assets" element={<Protected roles={["admin", "hr"]}><Assets /></Protected>} />
            <Route path="admin/organization" element={<Protected roles={["admin"]}><Organization /></Protected>} />
            <Route path="admin/audit" element={<Protected roles={["admin"]}><AuditLogs /></Protected>} />
            {/* Outbox contents include password-reset links, so the page is
                gated to the super admin in both the API and the UI. */}
            <Route path="admin/emails" element={<Protected roles={["admin"]}><EmailOutbox /></Protected>} />
            <Route path="assignments" element={<Protected roles={["admin", "manager"]}><Tasks /></Protected>} />
            <Route path="my-tasks" element={<MyTasks />} />
            <Route path="chat" element={<Chat />} />
            <Route path="progress" element={<ProgressReport />} />
            <Route path="teams" element={<Protected roles={["admin", "hr", "manager"]}><Teams /></Protected>} />
            <Route path="complaints" element={<Complaints />} />
            <Route path="appraisals" element={<Appraisals />} />
            <Route path="working-hours-settings" element={<Protected roles={["admin", "hr"]}><WorkingHoursSettings /></Protected>} />
            {/* Unknown in-app URL (e.g. an outdated notification link) stays inside
                the workspace instead of falling through to the public landing page. */}
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
