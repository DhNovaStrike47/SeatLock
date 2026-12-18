import HoldTimer from "./HoldTimer.jsx";
import Spinner from "./Spinner.jsx";
import { formatINR, parseLabel } from "../api/client";
import { discountFor } from "../hooks/useOffer";

export default function CheckoutPanel({
  user,
  offer,
  selected,
  attendees,
  onAttendeeChange,
  booking,
  busy,
  provider,
  simulateFail,
  onSimulateFailChange,
  maxSeats,
  together,
  onTogetherChange,
  groupSize,
  onGroupSizeChange,
  closedReason,
  onRequireLogin,
  onHold,
  onPay,
  onCancel,
  onClear,
  onExpire,
}) {
  // Guests may browse the seat map, but booking needs an account
  if (!user) {
    return (
      <aside className="panel guest-panel">
        <h2>Your booking</h2>
        <div className="empty">
          <div className="empty-icon">🎟️</div>
          <p className="muted">Browse the seat map freely. You only need an account to pick seats and pay.</p>
        </div>
        <button className="btn primary" onClick={() => onRequireLogin("login")}>
          Log in to book seats
        </button>
        <button className="btn ghost" onClick={() => onRequireLogin("register")}>
          Create an account
        </button>
      </aside>
    );
  }

  const labels = Object.keys(selected);
  const total = labels.reduce((sum, l) => sum + selected[l], 0);
  const discount = discountFor(total, offer); // preview only, the server decides the real amount

  return (
    <aside className="panel">
      <h2>Your booking</h2>

      {booking ? (
        <>
          <HoldTimer expiresAt={booking.expiresAt} onExpire={onExpire} />

          <div className="seat-lines">
            {booking.items.map((it) => (
              <div className="seat-line" key={it.label}>
                <div className="seat-line-top">
                  <strong>{it.label}</strong>
                  <span>{formatINR(it.price)}</span>
                </div>
                <span className="muted small">
                  Section {it.section} · Row {it.row} · Seat {it.number}
                </span>
                <span className="small">👤 {it.attendee}</span>
              </div>
            ))}
          </div>

          {booking.discount > 0 && (
            <div className="price-rows">
              <div className="price-row">
                <span>Subtotal</span>
                <span>{formatINR(booking.subtotal ?? booking.amount + booking.discount)}</span>
              </div>
              <div className="price-row offer-row">
                <span>🎁 First booking offer ({booking.discountPercent}% off)</span>
                <span>− {formatINR(booking.discount)}</span>
              </div>
            </div>
          )}

          <div className="total">
            <span>Total payable ({booking.items.length} seat{booking.items.length > 1 ? "s" : ""})</span>
            <strong>{formatINR(booking.amount)}</strong>
          </div>

          {provider === "mock" && (
            <label className="check">
              <input
                type="checkbox"
                checked={simulateFail}
                onChange={(e) => onSimulateFailChange(e.target.checked)}
              />
              Simulate payment failure
            </label>
          )}

          <button className="btn primary" disabled={busy} onClick={onPay}>
            {busy ? <><Spinner /> Processing...</> : <>🔒 Pay {formatINR(booking.amount)}</>}
          </button>
          <button className="btn ghost" disabled={busy} onClick={onCancel}>
            Cancel hold
          </button>
          {provider === "razorpay" && (
            <p className="secure">Secure checkout by Razorpay · Test mode, no real money</p>
          )}
        </>
      ) : (
        <>
          <div className="group-box">
            <div>
              <strong>
                {labels.length} of {maxSeats} seats selected
              </strong>
              <p className="muted small">
                {together && groupSize > 1
                  ? `Click one seat to pick ${groupSize} seats side by side`
                  : "Click any seats, in any row or section"}
              </p>
            </div>
          </div>

          {maxSeats > 1 && (
            <label className="check">
              <input type="checkbox" checked={together} onChange={(e) => onTogetherChange(e.target.checked)} />
              Seats together (side by side)
            </label>
          )}

          {together && (
            <div className="group-box">
              <div>
                <strong>Group size</strong>
                <p className="muted small">Number of people sitting together</p>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  disabled={groupSize <= 2}
                  onClick={() => onGroupSizeChange(groupSize - 1)}
                  aria-label="Fewer people"
                >
                  −
                </button>
                <span>{groupSize}</span>
                <button
                  type="button"
                  disabled={groupSize >= maxSeats}
                  onClick={() => onGroupSizeChange(groupSize + 1)}
                  aria-label="More people"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {labels.length === 0 ? (
            <div className="empty">
              <div className="empty-icon">🎟️</div>
              <p className="muted">Pick up to {maxSeats} available seats on the map.</p>
            </div>
          ) : (
            <>
              <div className="seat-lines">
                {labels.map((l, i) => {
                  const p = parseLabel(l);
                  return (
                    <div className="seat-line" key={l}>
                      <div className="seat-line-top">
                        <strong>{l}</strong>
                        <span>{formatINR(selected[l])}</span>
                      </div>
                      <span className="muted small">
                        Section {p.section} · Row {p.row} · Seat {p.number}
                      </span>
                      <input
                        className="input"
                        placeholder={i === 0 ? user.name : `Guest ${i + 1} name`}
                        value={attendees[l] ?? ""}
                        maxLength={40}
                        onChange={(e) => onAttendeeChange(l, e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>

              {discount > 0 && (
                <div className="price-rows">
                  <div className="price-row">
                    <span>Subtotal</span>
                    <span>{formatINR(total)}</span>
                  </div>
                  <div className="price-row offer-row">
                    <span>🎁 First booking offer ({offer.percent}% off)</span>
                    <span>− {formatINR(discount)}</span>
                  </div>
                </div>
              )}

              <div className="total">
                <span>Total payable ({labels.length} seat{labels.length > 1 ? "s" : ""})</span>
                <strong>{formatINR(total - discount)}</strong>
              </div>

              {closedReason ? (
                <div className="closed-note">{closedReason}</div>
              ) : (
                <button className="btn primary btn-hold" disabled={busy} onClick={onHold}>
                  {busy ? <><Spinner /> Holding...</> : "Hold seats"}
                </button>
              )}
              <button className="btn ghost" disabled={busy} onClick={onClear}>
                Clear selection
              </button>
            </>
          )}

          {labels.length === 0 && closedReason && <div className="closed-note">{closedReason}</div>}
        </>
      )}
    </aside>
  );
}