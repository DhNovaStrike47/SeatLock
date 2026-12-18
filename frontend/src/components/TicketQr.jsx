import { useEffect, useState } from "react";
import api, { formatTime } from "../api/client";
import QrCode from "./QrCode.jsx";

// One request per booking (not per seat), reused for a few seconds
const cache = new Map(); // bookingId -> { at, promise }
const TTL = 15000;

function loadTickets(bookingId) {
  const hit = cache.get(bookingId);
  if (hit && Date.now() - hit.at < TTL) return hit.promise;
  const promise = api
    .get(`/tickets/booking/${bookingId}`)
    .then(({ data }) => data)
    .catch((err) => {
      cache.delete(bookingId);
      throw err;
    });
  cache.set(bookingId, { at: Date.now(), promise });
  return promise;
}

// The QR code, short ticket number and USED / EXPIRED stamp for one seat of a paid booking.
// Drop it inside a ticket: <TicketQr bookingId={booking._id} index={index} />
export default function TicketQr({ bookingId, index }) {
  const [ticket, setTicket] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = () =>
      loadTickets(bookingId)
        .then((data) => {
          if (!alive) return;
          setTicket(data.tickets[index] || null);
          setFailed(false);
        })
        .catch(() => alive && setFailed(true));

    run();
    const timer = setInterval(run, 30000); // a USED stamp shows up without a reload
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [bookingId, index]);

  if (!ticket) {
    return (
      <div className="tq">
        <div className="qr-box dead qr-wait" />
        <span className="tq-cap">{failed ? "QR not available. Reload the page." : "Loading QR..."}</span>
      </div>
    );
  }

  const live = ticket.state === "valid";
  const caption =
    ticket.state === "used"
      ? `Used at ${formatTime(ticket.usedAt)}`
      : ticket.state === "expired"
      ? "This ticket has expired"
      : "Works once · show at the gate";

  return (
    <div className="tq">
      <div className={`qr-box ${live ? "" : "dead"}`}>
        <QrCode value={ticket.code} />
        {ticket.state === "used" && <span className="stamp">USED</span>}
        {ticket.state === "expired" && <span className="stamp">EXPIRED</span>}
      </div>
      <span className="tq-no">{ticket.ticketNo}</span>
      <span className="tq-cap">{caption}</span>
    </div>
  );
}