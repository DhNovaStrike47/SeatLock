import { useCallback, useEffect, useState } from "react";
import api, { clearToken, getToken } from "./api/client";
import useHashRoute from "./hooks/useHashRoute";
import Layout from "./components/Layout.jsx";
import WelcomeSplash from "./components/WelcomeSplash.jsx";
import AuthModal from "./components/AuthModal.jsx";
import ShowsPage from "./pages/ShowsPage.jsx";
import ShowPage from "./pages/ShowPage.jsx";
import MyBookingsPage from "./pages/MyBookingsPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import ScanPage from "./pages/ScanPage.jsx";
import InfoPage from "./pages/InfoPage.jsx";
import { INFO_PAGES } from "./utils/siteInfo";

const USER_KEY = "concert-user";

function loadUser() {
  try {
    return getToken() ? JSON.parse(sessionStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
}

function parseRoute(path) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "show" && parts[1]) return { name: "show", showId: parts[1] };
  if (INFO_PAGES.some((p) => p.slug === parts[0])) return { name: "info", slug: parts[0] };
  if (parts[0] === "bookings") return { name: "bookings" };
  if (parts[0] === "admin") return { name: "admin" };
  if (["scan", "scanner", "scan-tickets"].includes(parts[0])) return { name: "scan" };
  return { name: "shows" };
}

// shown instead of a page that needs an account
function LoginNeeded({ what, onLogin }) {
  return (
    <div className="empty-page">
      <div className="empty-icon">🔒</div>
      <p>Please log in to see {what}.</p>
      <button className="btn primary link-btn-block" onClick={() => onLogin(`Log in to see ${what}`)}>
        Log in or sign up
      </button>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(loadUser);
  const [phase, setPhase] = useState(""); // "" | "intro" | "opening": the welcome animation after a fresh login
  const [auth, setAuth] = useState(null); // null = pop-up closed, otherwise { reason, mode }
  const path = useHashRoute();
  const route = parseRoute(path);

  const requireLogin = useCallback((reason, mode = "login") => setAuth({ reason, mode }), []);
  const closeAuth = useCallback(() => setAuth(null), []);
  const openCurtains = useCallback(() => setPhase("opening"), []);
  const finishWelcome = useCallback(() => setPhase(""), []);

  // The role can change on the server, so refresh the user once per page load
  useEffect(() => {
    if (!getToken()) return;
    api
      .get("/auth/me")
      .then(({ data }) => {
        sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
        setUser(data.user);
      })
      .catch((err) => {
        // The token is no longer valid (expired, or the server secret changed): sign out now instead of
        // showing a logged-in page that fails on the first click. (/auth calls are skipped by the API client.)
        if (err.response?.status === 401) {
          clearToken();
          window.dispatchEvent(new Event("auth:expired"));
        }
      });
  }, []);

  // The API client fires this when the server says the token is invalid or expired
  useEffect(() => {
    const onExpired = () => {
      sessionStorage.removeItem(USER_KEY);
      setUser(null);
      setPhase("");
      setAuth({ reason: "Your session expired. Please log in again.", mode: "login" });
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  function handleAuth(u) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
    setAuth(null);
    setPhase("intro"); // welcome animation (only after a real login, not on refresh)
  }

  function logout() {
    clearToken();
    sessionStorage.removeItem(USER_KEY);
    setUser(null);
    setPhase("");
  }

  return (
    <>
      <Layout user={user} route={route} onLogout={logout} onLogin={requireLogin} phase={phase}>
        {route.name === "shows" && <ShowsPage user={user} onRequireLogin={requireLogin} />}
        {route.name === "show" && (
          <ShowPage key={route.showId} showId={route.showId} user={user} onRequireLogin={requireLogin} />
        )}
        {route.name === "bookings" &&
          (user ? <MyBookingsPage user={user} /> : <LoginNeeded what="your bookings" onLogin={requireLogin} />)}
        {route.name === "admin" &&
          (user ? <AdminPage user={user} /> : <LoginNeeded what="the admin page" onLogin={requireLogin} />)}
        {route.name === "info" && <InfoPage slug={route.slug} user={user} />}
        {route.name === "scan" &&
          (user ? <ScanPage user={user} /> : <LoginNeeded what="the ticket scanner" onLogin={requireLogin} />)}
      </Layout>

      {auth && <AuthModal reason={auth.reason} initialMode={auth.mode} onClose={closeAuth} onAuth={handleAuth} />}
      {phase && user && <WelcomeSplash name={user.name} onOpen={openCurtains} onDone={finishWelcome} />}
    </>
  );
}