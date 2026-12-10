import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { useAuth } from "./AuthContext.jsx";
import { authFetch } from "../lib/api.js";
import { connectSocket, disconnectSocket } from "../lib/socket.js";

export const DataContext = createContext(null);

// Shared data layer: notifications, chat unread, pending-leave count + toasts.
// Polling only runs for a signed-in user so public pages stay quiet.
export const DataContextProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [leavePending, setLeavePending] = useState(0);
  // Increments only when the employee, reporting-line or asset revision changes.
  // Data views include it in their fetch effects to refresh without a reload.
  const [employeeRevision, setEmployeeRevision] = useState(0);
  const employeeRevisionRef = useRef("");
  const employeeRevisionCheckInFlight = useRef(false);
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  // One small fetch helper for the three badge refreshers below: ask, take
  // the JSON if the reply is fine, apply it. Any failure stays silent and
  // keeps the last good numbers on screen.
  const refresh = useCallback(async (path, apply) => {
    try {
      const res = await authFetch(path);
      if (!res.ok) return;
      apply(await res.json().catch(() => ({})));
    } catch {
      /* silent */
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    await refresh("/api/notifications", (data) => {
      setNotifications(data.notifications || []);
      setUnread(data.unread || 0);
    });
  }, [refresh]);

  const refreshChatUnread = useCallback(async () => {
    await refresh("/api/chat/unread", (data) => setChatUnread(data.total || 0));
  }, [refresh]);

  const refreshLeavePending = useCallback(async () => {
    await refresh("/api/leave/pending-count", (data) => setLeavePending(data.count || 0));
  }, [refresh]);

  const checkEmployeeRevision = useCallback(async () => {
    if (employeeRevisionCheckInFlight.current) return;
    employeeRevisionCheckInFlight.current = true;
    try {
      const res = await authFetch("/api/employees/revision");
      if (!res.ok) return;
      const data = await res.json();
      if (!data.revision) return;
      if (employeeRevisionRef.current && data.revision !== employeeRevisionRef.current) {
        setEmployeeRevision((version) => version + 1);
      }
      employeeRevisionRef.current = data.revision;
    } catch {
      /* silent — keep showing the last successful data */
    } finally {
      employeeRevisionCheckInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    // Signed out (landing / about / contact / login), or held on a temporary
    // password: clear badges, don't poll endpoints the server will refuse.
    if (!user || user.mustChangePassword) {
      setNotifications([]);
      setUnread(0);
      setChatUnread(0);
      setLeavePending(0);
      employeeRevisionRef.current = "";
      return undefined;
    }

    // Every routing level carries the leave badge: managers see their team,
    // HR sees manager requests, admin sees everything.
    const isLeaveApprover = ["admin", "hr", "manager"].includes(user.role);
    refreshNotifications();
    refreshChatUnread();
    if (isLeaveApprover) refreshLeavePending();
    checkEmployeeRevision();

    // Background tabs do not need to poll: a hidden tab would otherwise spend
    // requests for as long as it stays open.
    const visible = () => document.visibilityState === "visible";
    const interval = setInterval(() => { if (visible()) refreshNotifications(); }, 15000);
    const chatInterval = setInterval(() => { if (visible()) refreshChatUnread(); }, 8000);
    const leaveInterval = isLeaveApprover
      ? setInterval(() => { if (visible()) refreshLeavePending(); }, 20000)
      : null;
    const revisionInterval = setInterval(() => { if (visible()) checkEmployeeRevision(); }, 15000);

    // Catch up immediately when the user returns to the tab instead of waiting
    // for the next interval tick.
    const onVisible = () => {
      if (!visible()) return;
      refreshNotifications();
      refreshChatUnread();
      if (isLeaveApprover) refreshLeavePending();
      checkEmployeeRevision();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      clearInterval(interval);
      clearInterval(chatInterval);
      if (leaveInterval) clearInterval(leaveInterval);
      clearInterval(revisionInterval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [user, refreshNotifications, refreshChatUnread, refreshLeavePending, checkEmployeeRevision]);

  // Real-time updates: the server pushes a notification or chat message and
  // the badges refresh at once. The intervals above remain a slow safety net
  // that reconciles anything missed while the socket was down.
  useEffect(() => {
    if (!user || user.mustChangePassword) return undefined;

    const socket = connectSocket();
    const onNotification = () => refreshNotifications();
    const onChatMessage = () => refreshChatUnread();

    socket.on("notification", onNotification);
    socket.on("chat:message", onChatMessage);

    return () => {
      socket.off("notification", onNotification);
      socket.off("chat:message", onChatMessage);
      disconnectSocket();
    };
  }, [user?._id, user?.mustChangePassword, refreshNotifications, refreshChatUnread]);

  const markRead = async (id) => {
    await authFetch(`/api/notifications/${id}/read`, { method: "PUT" });
    refreshNotifications();
  };

  const markAllRead = async () => {
    await authFetch("/api/notifications/read-all", { method: "PUT" });
    refreshNotifications();
  };

  const markLeaveQueueRead = useCallback(async () => {
    await authFetch("/api/notifications/read-leave-queue", { method: "PUT" });
    refreshNotifications();
  }, [refreshNotifications]);

  return (
    <DataContext.Provider
      value={{
        notifications, unread, refreshNotifications, markRead, markAllRead, markLeaveQueueRead,
        chatUnread, refreshChatUnread,
        leavePending, refreshLeavePending,
        employeeRevision,
        toasts, toast,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

// Backwards-compatible export used in main.jsx
export const DataContextProviderDefault = DataContextProvider;
export const DataProvider = DataContextProvider;
export const useData = () => useContext(DataContext);
