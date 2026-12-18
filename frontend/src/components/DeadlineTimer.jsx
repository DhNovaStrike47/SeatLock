import useNow from "../hooks/useNow";
import { bookingStateOf, formatDateTime } from "../api/client";

const pad = (n) => String(n).padStart(2, "0");

function split(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

function levelOf(ms) {
  if (ms <= 5 * 60 * 1000) return "critical";
  if (ms <= 60 * 60 * 1000) return "urgent";
  if (ms <= 24 * 60 * 60 * 1000) return "soon";
  return "calm";
}

const MESSAGES = {
  calm: "Booking is open. Grab your seats before the deadline.",
  soon: "Closing soon. Less than a day left to book.",
  urgent: "Hurry! Less than an hour left.",
  critical: "Last minutes! Holds and payments stop at zero.",
};

// key={value} restarts the CSS animation each time the number changes
function Unit({ value, label }) {
  return (
    <div className="dl-unit">
      <div className="dl-box">
        <span key={value} className="dl-num">
          {pad(value)}
        </span>
      </div>
      <small>{label}</small>
    </div>
  );
}

export default function DeadlineTimer({ show, compact = false }) {
  const now = useNow(1000);
  const state = bookingStateOf(show, now);
  const opens = new Date(show.bookingOpensAt).getTime();
  const closes = new Date(show.bookingDeadline).getTime();

  // ----- finished states -----
  if (state === "closed" || state === "cancelled") {
    const text = state === "cancelled" ? "Concert cancelled" : "Booking closed";
    if (compact) return <span className="dl-chip closed">🔒 {text}</span>;
    return (
      <div className="dl closed">
        <div className="dl-head">
          <span className="dl-title">🔒 {text}</span>
          {state === "closed" && <span className="dl-when">{formatDateTime(closes)}</span>}
        </div>
        <p className="dl-msg">
          {state === "closed"
            ? "The deadline has passed. New holds and payments are no longer accepted."
            : "Booking has stopped for this concert."}
        </p>
      </div>
    );
  }

  const upcoming = state === "upcoming";
  const ms = (upcoming ? opens : closes) - now;
  const level = upcoming ? "upcoming" : levelOf(ms);
  const t = split(ms);

  // ----- compact one-line version (concert cards) -----
  if (compact) {
    const text = t.d > 0 ? `${t.d}d ${pad(t.h)}h ${pad(t.m)}m ${pad(t.s)}s` : `${pad(t.h)}:${pad(t.m)}:${pad(t.s)}`;
    return (
      <span className={`dl-chip ${level}`}>
        {upcoming ? "🔔 Opens in" : "⏳ Closes in"} {text}
      </span>
    );
  }

  // ----- full timer -----
  const pct = upcoming ? 0 : Math.min(100, Math.max(0, ((now - opens) / (closes - opens)) * 100));

  return (
    <div className={`dl ${level}`}>
      <div className="dl-head">
        <span className="dl-title">{upcoming ? "🔔 Booking opens in" : "⏳ Booking closes in"}</span>
        <span className="dl-when">{formatDateTime(upcoming ? opens : closes)}</span>
      </div>

      <div className="dl-units">
        <Unit value={t.d} label="days" />
        <span className="dl-colon">:</span>
        <Unit value={t.h} label="hours" />
        <span className="dl-colon">:</span>
        <Unit value={t.m} label="mins" />
        <span className="dl-colon">:</span>
        <Unit value={t.s} label="secs" />
      </div>

      {!upcoming && (
        <div className="dl-bar" title={`${Math.round(pct)}% of the booking window has passed`}>
          <div className="dl-fill" style={{ width: `${pct}%` }} />
        </div>
      )}

      <p className="dl-msg">
        {upcoming ? "Get ready! Seats go on sale when the timer reaches zero." : MESSAGES[level]}
      </p>
    </div>
  );
}