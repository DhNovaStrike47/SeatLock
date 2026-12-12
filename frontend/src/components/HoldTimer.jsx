import { useEffect, useRef, useState } from "react";

const remaining = (expiresAt) => Math.max(0, new Date(expiresAt).getTime() - Date.now());

export default function HoldTimer({ expiresAt, onExpire }) {
  const [ms, setMs] = useState(() => remaining(expiresAt));
  const expireRef = useRef(onExpire);

  useEffect(() => {
    expireRef.current = onExpire;
  });

  useEffect(() => {
    let done = false;
    const id = setInterval(() => {
      const left = remaining(expiresAt);
      setMs(left);
      if (left <= 0 && !done) {
        done = true;
        clearInterval(id);
        expireRef.current?.();
      }
    }, 250);
    return () => clearInterval(id);
  }, [expiresAt]);

  const totalSec = Math.ceil(ms / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const ss = String(totalSec % 60).padStart(2, "0");

  return (
    <div className={`timer ${totalSec <= 60 ? "danger" : ""}`}>
      <span>Seats held for</span>
      <strong>
        {mm}:{ss}
      </strong>
    </div>
  );
}