import { useState } from "react";
import api, { errorMessage, setToken } from "../api/client";

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body =
        mode === "register" ? form : { email: form.email, password: form.password };
      const { data } = await api.post(`/auth/${mode}`, body);
      setToken(data.token);
      onAuth(data.user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <h1>🎤 Concert Seat Booking</h1>
        <p className="muted">
          {mode === "login" ? "Log in to book seats." : "Create an account to book seats."}
        </p>

        {mode === "register" && (
          <input placeholder="Your name" value={form.name} onChange={set("name")} maxLength={50} required />
        )}
        <input type="email" placeholder="Email" value={form.email} onChange={set("email")} required />
        <input
          type="password"
          placeholder="Password (min 6 characters)"
          value={form.password}
          onChange={set("password")}
          minLength={6}
          required
        />

        {error && <div className="error-text">{error}</div>}

        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Please wait..." : mode === "login" ? "Log in" : "Register"}
        </button>

        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "New here? Create an account" : "Already registered? Log in"}
        </button>
      </form>
    </div>
  );
}