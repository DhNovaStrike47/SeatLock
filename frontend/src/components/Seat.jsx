import { memo } from "react";

// state: "available" | "selected" | "mine" | "held" | "sold"
// Props are all primitives, so React.memo skips re-rendering unchanged seats.
function Seat({ label, price, state, onToggle }) {
  const clickable = state === "available" || state === "selected";
  return (
    <button
      type="button"
      className={`seat ${state}`}
      disabled={!clickable}
      title={`${label} · ₹${price} · ${state}`}
      aria-label={`Seat ${label}, ${state}`}
      onClick={() => onToggle(label, price)}
    />
  );
}

export default memo(Seat);