import { useCallback, useEffect, useState } from "react";
import api, { errorMessage, formatDateTime, formatINR, buildMapUrl } from "../api/client";
import Splash from "../components/Splash.jsx";
import TicketCard from "../components/TicketCard.jsx";
import PrintTickets from "../components/PrintTickets.jsx";
import { downloadReceipt } from "../utils/receiptPdf.js";

export default function MyBookingsPage({ user }) {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(null); // the booking being printed

  useEffect(() => {
    api
      .get("/bookings/mine")
      .then(({ data }) => setBookings(data.bookings))
      .catch((err) => {
        setError(errorMessage(err));
        setBookings([]);
      });
  }, []);

  const donePrinting = useCallback(() => setPrinting(null), []);

  if (!bookings) return <Splash inline text="Loading your bookings..." />;

  const active = bookings.filter((b) => b.status === "pending");
  const isPast = (b) => Boolean(b.validUntil) && new Date(b.validUntil) < new Date(); // concert is over
  const paid = bookings.filter((b) => b.status === "paid" && !isPast(b));
  const past = bookings.filter((b) => b.status === "paid" && isPast(b));
  const refunded = bookings.filter((b) => b.status === "refunded");
  const ticketCount = paid.reduce((n, b) => n + b.items.length, 0);

  return (
    <main>
      <h2 className="page-title">My bookings</h2>
      {error && <div className="closed-note">{error}</div>}

      {bookings.length === 0 && !error && (
        <div className="empty-page">
          <div className="empty-icon">🎟️</div>
          <p>You have no bookings yet.</p>
          <a className="btn primary link-btn-block" href="#/">
            Browse concerts
          </a>
        </div>
      )}

      {paid.length > 0 && (
        <p className="muted">
          {ticketCount} ticket{ticketCount > 1 ? "s" : ""} in {paid.length} booking{paid.length > 1 ? "s" : ""}
        </p>
      )}

      {active.length > 0 && (
        <section>
          <h3 className="section-title">Active holds, waiting for payment</h3>
          {active.map((b) => (
            <div className="booking-card" key={b._id}>
              <div className="booking-head">
                <div>
                  <strong>{b.show?.title || "Concert"}</strong>
                  <p className="muted small">
                    Seats {b.seats.join(", ")} · {formatINR(b.amount)} · hold ends {formatDateTime(b.expiresAt)}
                  </p>
                </div>
                <a className="btn primary small" href={`#/show/${b.showId}`}>
                  Continue to pay
                </a>
              </div>
            </div>
          ))}
        </section>
      )}

      {paid.length > 0 && (
        <section>
          <h3 className="section-title">Upcoming tickets</h3>
          {paid.map((b) => (
            <div className="booking-card" key={b._id}>
              <div className="booking-head">
                <div>
                  <strong>{b.show?.title || "Concert"}</strong>
                  <p className="muted small">
                    Paid {formatINR(b.amount)} on {formatDateTime(b.paidAt || b.updatedAt)} · Booking{" "}
                    {String(b._id).slice(-8).toUpperCase()}
                  </p>
                </div>
                <div className="booking-actions">
                  {b.show && (
                    <>
                      <button
                        className="btn small ghost"
                        onClick={() => downloadReceipt({ booking: b, show: b.show, user })}
                      >
                        ⬇ Receipt (PDF)
                      </button>
                      <button className="btn small ghost" onClick={() => setPrinting(b)}>
                        🖨 Print tickets
                      </button>
                      <a
                        className="btn small ghost"
                        href={buildMapUrl(b.show)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        🗺 Map
                      </a>
                    </>
                  )}
                </div>
              </div>

              {b.show ? (
                <div className="tickets-grid">
                  {b.items.map((item, i) => (
                    <TicketCard key={item.label} show={b.show} item={item} booking={b} buyer={user.name} index={i} />
                  ))}
                </div>
              ) : (
                <p className="muted small">
                  Seats: {b.seats.join(", ")} (concert details are no longer available)
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {past.length > 0 && (
        <section>
          <h3 className="section-title">Past concerts</h3>
          {past.map((b) => (
            <div className="booking-card" key={b._id}>
              <div className="booking-head">
                <div>
                  <strong>{b.show?.title || "Concert"}</strong>
                  <p className="muted small">
                    Seats {b.seats.join(", ")} · {formatINR(b.amount)} · {formatDateTime(b.show?.startsAt)}
                  </p>
                </div>
                {b.show && (
                  <button className="btn small ghost" onClick={() => downloadReceipt({ booking: b, show: b.show, user })}>
                    ⬇ Receipt (PDF)
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {refunded.length > 0 && (
        <section>
          <h3 className="section-title">Refunded</h3>
          {refunded.map((b) => (
            <div className="booking-card" key={b._id}>
              <strong>{b.show?.title || "Concert"}</strong>
              <p className="muted small">
                Seats {b.seats.join(", ")} · {formatINR(b.amount)} was refunded because the seats were no longer held.
              </p>
            </div>
          ))}
        </section>
      )}

      {printing && printing.show && (
        <PrintTickets booking={printing} show={printing.show} buyer={user.name} onDone={donePrinting} />
      )}
    </main>
  );
}