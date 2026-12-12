import HoldTimer from "./HoldTimer.jsx";
import { formatINR } from "../api/client";

export default function CheckoutPanel({
  selected,
  booking,
  busy,
  notice,
  simulateFail,
  onSimulateFailChange,
  onHold,
  onPay,
  onCancel,
  onClear,
  onExpire,
}) {
  const labels = Object.keys(selected);
  const total = labels.reduce((sum, l) => sum + selected[l], 0);

  return (
    <aside className="panel">
      <h2>Your booking</h2>

      {notice && <div className={`notice ${notice.type}`}>{notice.text}</div>}

      {booking ? (
        <>
          <HoldTimer expiresAt={booking.expiresAt} onExpire={onExpire} />
          <div className="chips">
            {booking.seats.map((l) => (
              <span className="chip mine" key={l}>
                {l}
              </span>
            ))}
          </div>
          <div className="total">
            <span>Total</span>
            <strong>{formatINR(booking.amount)}</strong>
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={simulateFail}
              onChange={(e) => onSimulateFailChange(e.target.checked)}
            />
            Simulate payment failure
          </label>

          <button className="btn primary" disabled={busy} onClick={onPay}>
            {busy ? "Processing..." : "Pay now"}
          </button>
          <button className="btn ghost" disabled={busy} onClick={onCancel}>
            Cancel hold
          </button>
        </>
      ) : labels.length === 0 ? (
        <p className="muted">Pick up to 6 available seats on the map.</p>
      ) : (
        <>
          <div className="chips">
            {labels.map((l) => (
              <span className="chip" key={l}>
                {l}
              </span>
            ))}
          </div>
          <div className="total">
            <span>
              {labels.length} seat{labels.length > 1 ? "s" : ""}
            </span>
            <strong>{formatINR(total)}</strong>
          </div>
          <button className="btn primary" disabled={busy} onClick={onHold}>
            {busy ? "Holding..." : "Hold seats"}
          </button>
          <button className="btn ghost" disabled={busy} onClick={onClear}>
            Clear selection
          </button>
        </>
      )}
    </aside>
  );
}