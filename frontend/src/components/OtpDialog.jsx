import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import api, { errorMessage } from "../api/client";
import useCountdown from "../hooks/useCountdown";
import OtpInput from "./OtpInput.jsx";
import Spinner from "./Spinner.jsx";
import Logo from "./Logo.jsx";

// Asks for the code emailed to the account before a payment starts.
// It sends the code by itself when it opens. onVerified() runs after the server accepted the code.
export default function OtpDialog({ bookingId, amountText = "", onVerified, onClose }) {
  const [otp, setOtp] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [phase, setPhase] = useState("sending"); // "sending" | "ready" | "failed"
  const [error, setError] = useState("");
  const [errorKey, setErrorKey] = useState(0); // restarts the shake animation
  const [busy, setBusy] = useState(false);
  const [devNote, setDevNote] = useState(false);
  const [left, startCountdown] = useCountdown();
  const sentRef = useRef(false); // React StrictMode runs effects twice in development: send only once

  // Esc closes the dialog and the page behind it does not scroll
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

  const showError = (text) => {
    setError(text);
    setErrorKey((k) => k + 1);
  };

  const sendCode = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(`/bookings/${bookingId}/otp`);
      setMaskedEmail(data.maskedEmail || "");
      setDevNote(data.delivered === false);
      setOtp("");
      setPhase("ready");
      startCountdown(data.resendInSeconds);
    } catch (err) {
      const wait = err.response?.data?.details?.retryAfter;
      if (err.response?.status === 429 && wait) {
        // a code was sent a moment ago: keep that one
        setPhase("ready");
        startCountdown(wait);
        showError(`${errorMessage(err)} Use the code we already sent.`);
      } else {
        setPhase((p) => (p === "sending" ? "failed" : p));
        showError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }, [bookingId, startCountdown]);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    sendCode();
  }, [sendCode]);

  async function verify(e) {
    e.preventDefault();
    if (busy || otp.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/bookings/${bookingId}/otp/verify`, { otp });
      onVerified();
    } catch (err) {
      showError(errorMessage(err));
      setOtp("");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="au-modal" role="dialog" aria-modal="true" aria-label="Confirm your payment">
      <form className="au-card au-card-modal" onSubmit={verify}>
        <button type="button" className="au-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="au-brand">
          <Logo />
        </div>

        <h1 className="au-title">Confirm your payment</h1>

        {phase === "sending" && (
          <p className="au-sub">
            <Spinner /> Sending a code to your email...
          </p>
        )}

        {phase === "failed" && (
          <>
            <p className="au-sub">We could not send the code.</p>
            {error && (
              <div className="au-error" role="alert" key={errorKey}>
                {error}
              </div>
            )}
            <button type="button" className="au-submit" onClick={sendCode} disabled={busy}>
              {busy ? <Spinner /> : "Try again"}
            </button>
          </>
        )}

        {phase === "ready" && (
          <>
            <p className="au-sub">
              Enter the 6-digit code sent to {maskedEmail || "your email"}.{amountText ? ` You are paying ${amountText}.` : ""}
            </p>

            <OtpInput value={otp} onChange={setOtp} disabled={busy} autoFocus />

            {error && (
              <div className="au-error" role="alert" key={errorKey}>
                {error}
              </div>
            )}
            {devNote && (
              <p className="otp-dev">
                Email is not set up on the server yet, so the code was printed in the backend terminal.
              </p>
            )}

            <button className="au-submit" type="submit" disabled={busy || otp.length !== 6}>
              {busy ? (
                <>
                  <Spinner /> Checking...
                </>
              ) : (
                "Verify and pay"
              )}
            </button>

            <p className="otp-row">
              Did not get it?{" "}
              <button type="button" className="otp-link" disabled={busy || left > 0} onClick={sendCode}>
                {left > 0 ? `Resend in ${left}s` : "Resend code"}
              </button>
            </p>
          </>
        )}
      </form>
    </div>,
    document.body
  );
}