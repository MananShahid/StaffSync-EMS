import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Info, X } from "lucide-react";
import { Sidebar } from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import Toasts from "./Toasts.jsx";
import WelcomeTour from "./WelcomeTour.jsx";
import { useAuth } from "../context/AuthContext.jsx";

// Matches the drawer-out keyframe in index.css.
const CLOSE_MS = 240;

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  const { pathname } = useLocation();
  const { showTour, sessionNotice, dismissSessionNotice } = useAuth();

  const openDrawer = useCallback(() => {
    clearTimeout(closeTimer.current);
    setClosing(false);
    setOpen(true);
  }, []);

  // The timer, not the animation, decides when the drawer is gone. If a frame
  // never arrives the panel still hides instead of floating over the page.
  const closeDrawer = useCallback(() => {
    clearTimeout(closeTimer.current);
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, CLOSE_MS);
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // Picking any destination dismisses the drawer with the same exit slide.
  // Keyed to the route only on purpose: including `open` would re-run this the
  // moment the drawer opens and immediately close it again.
  useEffect(() => {
    if (!open) return;
    closeDrawer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Escape is the second keyboard way out of the drawer.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeDrawer]);

  return (
    <div className="app-shell">
      <Sidebar open={open} closing={closing} onClose={closeDrawer} />
      <div
        className={`sidebar-backdrop ${open ? "show" : ""} ${closing ? "closing" : ""}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <div className="main-area">
        <Topbar onMenu={openDrawer} />
        {/* Reported to the account whose session the server ended, once that
            account is signed in again — not on the sign-in card. */}
        {sessionNotice && (
          <div className="session-notice" role="status">
            <Info size={15} />
            <span className="session-notice-text">{sessionNotice.message}</span>
            <button
              type="button"
              className="session-notice-close"
              onClick={dismissSessionNotice}
              aria-label="Dismiss notice"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        )}
        <main className="content">
          {/* Keying on the route lets each page replay its entrance animation
              after navigation instead of appearing abruptly. */}
          <div className="route-view" key={pathname}>
            <Outlet />
          </div>
        </main>
        <Toasts />
      </div>
      {/* First sign-in for a newly created account */}
      {showTour && <WelcomeTour />}
    </div>
  );
}
