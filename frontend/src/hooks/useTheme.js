import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "ems-theme";

const systemTheme = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

const storedTheme = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* Private browsing can throw on read — fall back to the OS preference. */
  }
  return systemTheme();
};

export function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // Native widgets (scrollbars, date pickers) follow the same choice.
  root.style.colorScheme = theme;
}

// Runs before React mounts so the first paint is already the right canvas.
export function initTheme() {
  applyTheme(storedTheme());
}

export function useTheme() {
  const [theme, setTheme] = useState(storedTheme);

  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* A blocked write only costs persistence, not this session. */
    }
  }, [theme]);

  // A second tab toggling the theme must not desync this one.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  return { theme, setTheme, toggle };
}
