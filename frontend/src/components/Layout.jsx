import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import Footer from "./Footer.jsx";
import useTheme from "../hooks/useTheme";

// phase: "" | "intro" | "opening" (the welcome animation after login)
export default function Layout({ user, route, onLogout, onLogin, phase = "", children }) {
  const [theme, toggleTheme] = useTheme();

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
              <button className="btn small ghost" onClick={onLogout}>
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
    </div>
  );
}