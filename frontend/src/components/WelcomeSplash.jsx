import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "./Logo.jsx";

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Shown once right after a fresh login. onOpen = the curtains start opening,
// onDone = everything is finished and this component can go away.
export default function WelcomeSplash({ name, onOpen, onDone }) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const openRef = useRef(onOpen);
  const doneRef = useRef(onDone);

  useEffect(() => {
    openRef.current = onOpen;
    doneRef.current = onDone;
  });

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    openRef.current?.();
  }, []);

  // open the curtains by itself after about 2 seconds (click or Esc skips)
  useEffect(() => {
    const timer = setTimeout(close, prefersReducedMotion() ? 200 : 2000);
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  // remove the overlay once the curtains have finished opening
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => doneRef.current?.(), prefersReducedMotion() ? 100 : 1000);
    return () => clearTimeout(timer);
  }, [closing]);

  return (
    <div className={`ws ${closing ? "closing" : ""}`} onClick={close} role="dialog" aria-label="Welcome">
      <div className="ws-curtain left" />
      <div className="ws-curtain right" />
      <div className="ws-glow" />
      <div className="ws-beams" aria-hidden="true">
        <i /><i /><i />
      </div>
      <div className="ws-seam" />

      <div className="ws-center">
        <div className="ws-logo">
          <div className="ws-rings" aria-hidden="true">
            <i /><i /><i />
          </div>
          <Logo size="lg" />
        </div>
        <h2 className="ws-hello">
          Welcome, <span>{name}</span>
        </h2>
        <p className="ws-sub">Your front row is waiting</p>
        <div className="ws-bar" aria-hidden="true">
          <i />
        </div>
      </div>

      <small className="ws-skip">Click anywhere to skip</small>
    </div>
  );
}