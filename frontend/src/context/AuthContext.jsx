import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { authFetch } from "../lib/api.js";

export const AuthContext = createContext(null);

// A session the server ends (password changed or reset elsewhere) is reported to
// the account that owns it, never to the sign-in card: the note is stored per
// account and shown inside the workspace once that same account signs in again.
const NOTICE_TEXT =
  "You were signed out because this account's password was changed or reset. If you did not change it, ask an administrator to review your account.";

const noticeKey = (email) => `ems:sessionNotice:${String(email || "").trim().toLowerCase()}`;

const readNotice = (email) => {
  if (!email) return "";
  try {
    return localStorage.getItem(noticeKey(email)) || "";
  } catch {
    return "";
  }
};

const writeNotice = (email, message) => {
  if (!email) return;
  try {
    localStorage.setItem(noticeKey(email), message);
  } catch {
    /* storage unavailable — the note still shows for this session */
  }
};

const clearNotice = (email) => {
  if (!email) return;
  try {
    localStorage.removeItem(noticeKey(email));
  } catch {
    /* nothing to clean up */
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // { email, message } for the account whose session the server ended.
  const [sessionNotice, setSessionNotice] = useState(null);
  // A deliberate log-out clears the cookie, so any poll still in flight comes
  // back 401. That must not be reported as an involuntary sign-out.
  const signingOut = useRef(false);
  // The listener below runs from a plain browser event, outside React's state
  // updates, so it reads the signed-in account from this mirror.
  const userRef = useRef(null);

  const setCurrentUser = useCallback((next) => {
    userRef.current = next;
    setUser(next);
  }, []);

  useEffect(() => {
    let alive = true;
    // The startup probe is not a live session ending: with no cookie it always
    // answers 401, and treating that as one is what put this notice on the
    // login page on every launch.
    authFetch("/api/auth/me", {}, { notify401: false })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return;
        const next = d?.user || null;
        setCurrentUser(next);
        if (!next) return;
        // Restored after a reload so the note is not lost before it is read.
        const message = readNotice(next.email);
        if (message) setSessionNotice({ email: next.email, message });
      })
      .finally(() => { if (alive) setLoading(false); });

    // Fired by authFetch on a 401 while someone is signed in — a password
    // changed or reset elsewhere ended that account's session.
    const onSessionEnded = () => {
      const ended = userRef.current;
      if (!ended) return;
      setCurrentUser(null);
      if (signingOut.current) return;
      writeNotice(ended.email, NOTICE_TEXT);
      setSessionNotice({ email: ended.email, message: NOTICE_TEXT });
    };
    window.addEventListener("ems:session-ended", onSessionEnded);
    return () => {
      alive = false;
      window.removeEventListener("ems:session-ended", onSessionEnded);
    };
  }, [setCurrentUser]);

  const login = async (email, password) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Login failed (${res.status})`);
    signingOut.current = false;
    setCurrentUser(data.user);
    const message = readNotice(data.user.email);
    setSessionNotice(message ? { email: data.user.email, message } : null);
    return data;
  };

  const logout = async () => {
    signingOut.current = true;
    const email = userRef.current?.email;
    await authFetch("/api/auth/logout", { method: "POST" });
    // Leaving on purpose settles the note: it belonged to the session that was
    // already ended, and the account is now signing out by choice.
    clearNotice(email);
    setSessionNotice(null);
    setCurrentUser(null);
  };

  const dismissSessionNotice = useCallback(() => {
    setSessionNotice((notice) => {
      if (notice?.email) clearNotice(notice.email);
      return null;
    });
  }, []);

  // Newly created accounts have tourCompleted === false; legacy accounts where
  // the field is simply absent are treated as already toured.
  const showTour = !!user && user.tourCompleted === false;

  const completeTour = useCallback(async () => {
    // Dismiss right away for this session, persist in the background.
    setUser((u) => (u ? { ...u, tourCompleted: true } : u));
    try {
      await authFetch("/api/auth/tour-complete", { method: "POST" });
    } catch {
      /* stay dismissed for this session */
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        setUser: setCurrentUser,
        showTour,
        completeTour,
        sessionNotice,
        dismissSessionNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
