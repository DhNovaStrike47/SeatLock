import { useCallback, useEffect, useState } from "react";

// Counts down in whole seconds, e.g. for the "Resend code in 30s" button.
//   const [left, start] = useCountdown();
//   start(30);   // left becomes 30, 29, 28 ... 0
export default function useCountdown() {
  const [endsAt, setEndsAt] = useState(0); // when the countdown finishes (ms), 0 = idle
  const [left, setLeft] = useState(0); // seconds remaining

  // Stable function, so it is safe inside other hooks' dependency lists
  const start = useCallback((seconds) => {
    const s = Math.max(0, Math.ceil(Number(seconds) || 0));
    setLeft(s);
    setEndsAt(s ? Date.now() + s * 1000 : 0);
  }, []);

  useEffect(() => {
    if (!endsAt) return undefined;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) setEndsAt(0);
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  return [left, start];
}