import { useCallback, useEffect, useState } from "react";

const KEY = "seatlock-theme";

const systemTheme = () => (window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark");

function initialTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // storage can be blocked, fall back to the device setting
  }
  return systemTheme();
}

// Returns [theme, toggle]. The theme lives on <html data-theme="...">.
export default function useTheme() {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const toggle = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-anim"); // lets colours fade for a moment
    setTimeout(() => root.classList.remove("theme-anim"), 450);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // not saved, still works for this visit
    }
    setTheme(next);
  }, [theme]);

  return [theme, toggle];
}