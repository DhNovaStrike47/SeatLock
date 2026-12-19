import { useRef, useState } from "react";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import Footer from "./Footer.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";
import useTheme from "../hooks/useTheme";

// phase: "" | "intro" | "opening" (the welcome animation after login)
export default function Layout({ user, route, onLogout, onLogin, phase = "", children }) {
  const [theme, toggleTheme] = useTheme();

  // "Log out" asks first.
  const [askLogout, setAskLogout] = useState(false);
  if (!user && askLogout) setAskLogout(false); // the session ended by itself (it expired): close the question for good
  const logoutButton = useRef(null);
  const cancelLogout = () => {
    setAskLogout(false);
    logoutButton.current?.focus(); // keyboard users land back on the button they used
  };

  const link = (href, label, active) => (
    <a href={href} className={`nav-link ${active ? "active" : ""}`}>
      {label}
    </a>
  );

  return (
    <div className="app-shell">
      <div className={`page ${phase ? `enter-${phase}` : ""}`}>
        <header className="topbar">
          <a className="brand-link" href="#/" aria-label="SeatLock home">
            <h1 className="logo-h1">
              <Logo />
            </h1>
          </a>

          <nav className="nav">
            {link("#/", "Concerts", route.name === "shows" || route.name === "show")}
            {user && link("#/bookings", "My bookings", route.name === "bookings")}
            {user?.role === "admin" && link("#/admin", "Admin", route.name === "admin")}
            {user?.role === "admin" && link("#/scan", "Scan tickets", route.name === "scan")}
          </nav>

          {user ? (
            <div className="user">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <span>
                Signed in as <strong>{user.name}</strong>
              </span>
              <button ref={logoutButton} className="btn small ghost" onClick={() => setAskLogout(true)}>
                Log out
              </button>
            </div>
          ) : (
            <div className="user guest-actions">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button className="btn small ghost" onClick={() => onLogin(undefined, "login")}>
                Log in
              </button>
              <button className="btn small primary" onClick={() => onLogin(undefined, "register")}>
                Sign up
              </button>
            </div>
          )}
        </header>
        {children}
      </div>
      <Footer phase={phase} />

      {askLogout && (
        <ConfirmDialog
          icon="👋"
          title="Log out of SeatLock?"
          text="Seats you are holding stay reserved until the timer runs out. You will need to log in again to continue booking."
          confirmLabel="Log out"
          cancelLabel="Stay logged in"
          onCancel={cancelLogout}
          onConfirm={() => {
            setAskLogout(false);
            onLogout();
          }}
        />
      )}
    </div>
  );
}