import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import api, { errorMessage, setToken } from "../api/client";
import useCountdown from "../hooks/useCountdown";
import OtpInput from "./OtpInput.jsx";
import Spinner from "./Spinner.jsx";
import Logo from "./Logo.jsx";

// Three modes, each with two steps:
//   login    form: email + password            -> otp: the code emailed after a right password (when the server asks for it)
//   register form: name + email + password     -> otp: the code that proves the email
//   forgot   form: email                       -> otp: the code + a new password
export default function AuthModal({ reason, initialMode = "login", onClose, onAuth }) {
  const [mode, setMode] = useState(initialMode); // "login" | "register" | "forgot"
  const [step, setStep] = useState("form"); // "form" | "otp"
  const [form, setForm] = useState({ name: "", email: "", password: "" }); // password = the NEW password in forgot mode
  const [otp, setOtp] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [devNote, setDevNote] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [errorKey, setErrorKey] = useState(0); // restarts the shake animation
  const [busy, setBusy] = useState(false);
  const [left, startCountdown] = useCountdown(); // seconds until "Resend code" works again

  // Esc closes the pop-up and the page behind it does not scroll
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const showError = (text) => {
    setError(text);
    setErrorKey((k) => k + 1);
  };

  function switchMode(next) {
    setMode(next);
    setStep("form");
    setOtp("");
    setError("");
    if (next === "forgot") setForm((f) => ({ ...f, password: "" })); // the field now means "new password"
  }

  function backToForm() {
    setStep("form");
    setOtp("");
    setError("");
  }

  function enterOtpStep(data) {
    setSentTo(data.email || form.email);
    setDevNote(data.delivered === false);
    setOtp("");
    setError("");
    setStep("otp");
    startCountdown(data.resendInSeconds);
  }

  function finish(data) {
    setToken(data.token);
    onAuth(data.user);
  }

  // Asks the server for a (new) code for the current mode
  async function requestCode() {
    if (mode === "register") return (await api.post("/auth/register/start", form)).data;
    if (mode === "forgot") return (await api.post("/auth/forgot/start", { email: form.email })).data;
    return (await api.post("/auth/login", { email: form.email, password: form.password })).data;
  }

  async function resend() {
    if (busy || left > 0) return;
    setBusy(true);
    setError("");
    try {
      const data = await requestCode();
      if (data.token) return finish(data); // login code switched off meanwhile
      enterOtpStep(data);
    } catch (err) {
      const wait = err.response?.data?.details?.retryAfter;
      if (wait) startCountdown(wait);
      showError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (step === "form") {
        const data = await requestCode();
        if (data.token) finish(data); // login without a code (the server has LOGIN_OTP off)
        else enterOtpStep(data);
      } else if (mode === "login") {
        const { data } = await api.post("/auth/login/verify", { email: form.email, otp });
        finish(data);
      } else if (mode === "register") {
        const { data } = await api.post("/auth/register/verify", { email: form.email, otp });
        finish(data);
      } else {
        const { data } = await api.post("/auth/forgot/verify", { email: form.email, otp, password: form.password });
        finish(data);
      }
    } catch (err) {
      const wait = err.response?.data?.details?.retryAfter;
      if (mode === "login" && step === "form" && err.response?.status === 429 && wait) {
        // a login code was sent a moment ago: let the person use that one
        enterOtpStep({ email: form.email, delivered: true, resendInSeconds: wait });
        showError(`A code was already sent. Enter it, or wait ${wait} seconds to get a new one.`);
      } else {
        showError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const otpStep = step === "otp";
  const askName = mode === "register" && !otpStep;
  const askEmail = !otpStep;
  const askPassword = (mode !== "forgot" && !otpStep) || (mode === "forgot" && otpStep);
  const newPassword = mode === "forgot";

  const title = {
    login: otpStep ? "Check your email" : "Welcome back",
    register: otpStep ? "Verify your email" : "Create your account",
    forgot: otpStep ? "Reset your password" : "Forgot your password?",
  }[mode];
  const sub = {
    login: otpStep ? `Enter the 6-digit code we sent to ${sentTo} to finish logging in.` : "Log in to book your seats.",
    register: otpStep ? `Enter the 6-digit code we sent to ${sentTo}.` : "It takes less than a minute.",
    forgot: otpStep
      ? `Enter the 6-digit code we sent to ${sentTo} and choose a new password.`
      : "Enter your account email and we will send you a code.",
  }[mode];
  const buttonText = {
    login: otpStep ? "Verify and log in" : "Log in",
    register: otpStep ? "Verify and create account" : "Create account",
    forgot: otpStep ? "Reset password and log in" : "Send code",
  }[mode];
  const submitDisabled = busy || (otpStep && (otp.length !== 6 || (newPassword && form.password.length < 6)));

  return createPortal(
    <div
      className="au-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Log in or register"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form className="au-card au-card-modal" onSubmit={submit}>
        <button type="button" className="au-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="au-brand">
          <Logo />
        </div>

        {reason && <p className="au-reason">🔒 {reason}</p>}

        {mode !== "forgot" && (
          <div className={`au-tabs mode-${mode}`} role="tablist">
            <span className="au-slider" aria-hidden="true" />
            <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => switchMode("login")}>
              Log in
            </button>
            <button type="button" role="tab" aria-selected={mode === "register"} onClick={() => switchMode("register")}>
              Register
            </button>
          </div>
        )}

        <h1 className="au-title">{title}</h1>
        <p className="au-sub">{sub}</p>

        {askName && (
          <label className="au-field">
            <span className="au-ico">👤</span>
            <input
              placeholder="Your name"
              value={form.name}
              onChange={set("name")}
              maxLength={50}
              autoComplete="name"
              autoFocus
              required
            />
          </label>
        )}

        {askEmail && (
          <label className="au-field">
            <span className="au-ico">✉️</span>
            <input
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              autoFocus={mode !== "register"}
              required
            />
          </label>
        )}

        {otpStep && <OtpInput value={otp} onChange={setOtp} disabled={busy} autoFocus />}

        {askPassword && (
          <label className="au-field">
            <span className="au-ico">🔑</span>
            <input
              type={showPw ? "text" : "password"}
              placeholder={newPassword ? "New password (min 6 characters)" : "Password (min 6 characters)"}
              value={form.password}
              onChange={set("password")}
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
            />
            <button
              type="button"
              className="au-eye"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
            >
              {showPw ? "Hide" : "Show"}
            </button>
          </label>
        )}

        {mode === "login" && step === "form" && (
          <p className="otp-forgot">
            <button type="button" className="otp-link" onClick={() => switchMode("forgot")}>
              Forgot password?
            </button>
          </p>
        )}

        {error && (
          <div className="au-error" role="alert" key={errorKey}>
            {error}
          </div>
        )}

        {otpStep && devNote && (
          <p className="otp-dev">Email is not set up on the server yet, so the code was printed in the backend terminal.</p>
        )}

        <button className="au-submit" type="submit" disabled={submitDisabled}>
          {busy ? (
            <>
              <Spinner /> Please wait...
            </>
          ) : (
            buttonText
          )}
        </button>

        {otpStep && (
          <p className="otp-row">
            Did not get it?{" "}
            <button type="button" className="otp-link" disabled={busy || left > 0} onClick={resend}>
              {left > 0 ? `Resend in ${left}s` : "Resend code"}
            </button>
            {" · "}
            <button type="button" className="otp-link" onClick={backToForm}>
              Change details
            </button>
          </p>
        )}

        {!otpStep && mode !== "forgot" && (
          <p className="au-switch">
            {mode === "login" ? "New here?" : "Already registered?"}{" "}
            <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
              {mode === "login" ? "Create an account" : "Log in"}
            </button>
          </p>
        )}

        {!otpStep && mode === "forgot" && (
          <p className="au-switch">
            Remembered it?{" "}
            <button type="button" onClick={() => switchMode("login")}>
              Back to log in
            </button>
          </p>
        )}
      </form>
    </div>,
    document.body
  );
}