import { useEffect, useRef, useState } from "react";

const remaining = (expiresAt) => Math.max(0, new Date(expiresAt).getTime() - Date.now());
const RADIUS = 26;
const CIRC = 2 * Math.PI * RADIUS;

export default function HoldTimer({ expiresAt, onExpire }) {
  const [ms, setMs] = useState(() => remaining(expiresAt));
  const totalRef = useRef(Math.max(ms, 1000)); // the longest time seen, for the ring
  const expireRef = useRef(onExpire);

  useEffect(() => {
    expireRef.current = onExpire;
  });

  useEffect(() => {
    let done = false;
    const tick = () => {
      const left = remaining(expiresAt);
      if (left > totalRef.current) totalRef.current = left;
      setMs(left);
      if (left <= 0 && !done) {
        done = true;
        clearInterval(id);
        expireRef.current?.();
      }
    };
    const id = setInterval(tick, 250);
    tick();
    return () => clearInterval(id);
  }, [expiresAt]);

  const totalSec = Math.ceil(ms / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const ss = String(totalSec % 60).padStart(2, "0");
  const fraction = Math.min(1, ms / totalRef.current);

  return (
    <div className={`timer ${totalSec <= 60 ? "danger" : ""}`}>
      <svg className="ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle className="ring-bg" cx="30" cy="30" r={RADIUS} />
        <circle
          className="ring-fg"
          cx="30"
          cy="30"
          r={RADIUS}
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - fraction)}
        />
      </svg>
      <div className="timer-text">
        <span>Seats held for</span>
        <strong>{mm}:{ss}</strong>
      </div>
    </div>
  );
}