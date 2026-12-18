import { useEffect, useRef } from "react";

const ROWS = 7;
const COLS = 11;

const POINTS = [
  ["🎟️", "Pick your exact seat on a live map"],
  ["⏱️", "Seats are held for you while you pay"],
  ["🔒", "Secure checkout, never charged for a seat you do not get"],
  ["📄", "Instant e-tickets and PDF receipts"],
];

const STEPS = [
  ["1", "Browse concerts", "Search by artist, city or country. You do not need an account to look around."],
  ["2", "Pick your seats", "Choose seats anywhere on the live map. Book for friends and name every seat."],
  ["3", "Pay and go", "Pay securely before the timer ends and your tickets are ready right away."],
];

const EXTRAS = [
  "♥ Save favourite concerts",
  "🌍 Filter by country and city",
  "👥 Book for friends, one name per seat",
  "🎁 Welcome offer on your first booking",
  "🖨 Print your tickets",
];

// A fixed pattern, so the picture never changes between visits
function seatState(r, c) {
  if (r === 3 && (c === 4 || c === 5)) return "pick";
  const n = (r * 13 + c * 7 + r * c) % 11;
  if (n < 2) return "sold";
  if (n === 2) return "held";
  return "free";
}

// Fades a block in the first time it scrolls into view
function Reveal({ className = "", delay = 0, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!("IntersectionObserver" in window)) {
      el.classList.add("in");
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`} style={{ "--delay": `${delay}ms` }}>
      {children}
    </div>
  );
}

// Decorative seat map with floating chips (hidden from screen readers)
function HeroArt() {
  const seats = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) seats.push({ r, c, s: seatState(r, c) });

  return (
    <div className="lh-art" aria-hidden="true">
      <div className="lh-glow" />
      <div className="lh-map">
        <div className="lh-stage">STAGE</div>
        <div className="lh-seats">
          {seats.map(({ r, c, s }) => (
            <i key={`${r}-${c}`} className={`lh-seat ${s}`} style={{ "--d": `${((r * 5 + c * 3) % 17) * 0.23}s` }} />
          ))}
        </div>
        <div className="lh-legend">
          <span><i className="lh-dot free" /> Available</span>
          <span><i className="lh-dot pick" /> Your pick</span>
          <span><i className="lh-dot sold" /> Taken</span>
        </div>
      </div>
      <div className="lh-chip a">⏱ 04:59 seats held</div>
      <div className="lh-chip b">✓ Booking confirmed</div>
      <div className="lh-chip c">● Live updates</div>
    </div>
  );
}

// onExplore scrolls to the concert list.
export default function Landing({ onExplore, onRequireLogin }) {
  return (
    <div className="landing">
      <section className="lh">
        <div className="lh-main">
          <div className="lh-copy">
            <span className="lh-pill" style={{ "--i": 0 }}>
              <b /> Live seat updates
            </span>
            <h2 style={{ "--i": 1 }}>
              Feel the <span className="grad">front row.</span>
            </h2>
            <p className="lh-lead" style={{ "--i": 2 }}>
              SeatLock is a live concert booking platform. Browse shows, pick your exact seats on a real-time map,
              and we hold them while you pay. No double bookings.
            </p>
            <ul className="lh-points" style={{ "--i": 3 }}>
              {POINTS.map(([icon, text]) => (
                <li key={text}>
                  <span aria-hidden="true">{icon}</span>
                  {text}
                </li>
              ))}
            </ul>
            <div className="lh-cta" style={{ "--i": 4 }}>
              <button className="btn primary" onClick={onExplore}>
                Explore concerts ↓
              </button>
              <button className="btn ghost" onClick={() => onRequireLogin?.(undefined, "register")}>
                Create free account
              </button>
            </div>
            <p className="lh-trust" style={{ "--i": 5 }}>
              Free to browse · Secure online payments
            </p>
          </div>

          <HeroArt />
        </div>

        
        
      </section>

      <Reveal className="how">
        <span className="eyebrow">How it works</span>
        <h3>From search to seat in three steps</h3>
        <div className="how-steps">
          {STEPS.map(([n, title, text], i) => (
            <Reveal key={n} className="how-step" delay={i * 120}>
              <span className="how-num">{n}</span>
              <h4>{title}</h4>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
        {/* Infinite marquee: the list is rendered in two identical groups and the track slides left by exactly 50% */}
        <div className="extras" aria-label="Features">
          <div className="extras-track">
            {[0, 1].map((copy) => (
              <div className="extras-group" key={copy}>
                {[...EXTRAS, ...EXTRAS].map((t, i) => (
                  <span key={`${copy}-${i}`} className="extra" aria-hidden={copy === 1 || i >= EXTRAS.length ? "true" : undefined}>
                    {t}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </div>
  );
}