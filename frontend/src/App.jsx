import { useEffect, useState } from "react";
import ShowPage from "./pages/ShowPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import { clearToken, getToken } from "./api/client";

const USER_KEY = "concert-user";

function loadUser() {
  try {
    return getToken() ? JSON.parse(sessionStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(loadUser);

  // The API client fires this when the server says the token is invalid or expired
  useEffect(() => {
    const onExpired = () => {
      sessionStorage.removeItem(USER_KEY);
      setUser(null);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  function handleAuth(u) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
  }

  function logout() {
    clearToken();
    sessionStorage.removeItem(USER_KEY);
    setUser(null);
  }

  if (!user) return <AuthPage onAuth={handleAuth} />;
  return <ShowPage user={user} onLogout={logout} />;
}