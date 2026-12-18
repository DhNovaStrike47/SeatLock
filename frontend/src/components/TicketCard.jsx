import { formatDate, formatTime, formatINR, posterUrl } from "../api/client";
import TicketQr from "./TicketQr.jsx";

export default function TicketCard({ show, item, booking, buyer, index }) {
  const poster = posterUrl(show);
  const style = {
    "--accent": show.accent || "#6366f1",
    ...(poster ? { "--poster": `url("${poster}")` } : {}),
  };

  return (
    <article className={`ticket ${poster ? "has-poster" : ""}`} style={style}>
      <div className="ticket-main">
        <div className="ticket-top">
          <span className="ticket-brand">🎤 SEATLOCK</span>
          <span className="ticket-tag">ADMIT ONE</span>
        </div>
        <h3>{show.title}</h3>
        <p className="ticket-artist">
          {show.artist}
          {show.coArtist && <span className="ticket-co"> · with {show.coArtist}</span>}
        </p>

        <div className="ticket-grid">
          <div>
            <label>Date</label>
            <strong>{formatDate(show.startsAt)}</strong>
          </div>
          <div>
            <label>Time</label>
            <strong>{formatTime(show.startsAt)}</strong>
          </div>
          <div className="wide">
            <label>Venue</label>
            <strong>
              {show.venueName}, {show.city}
            </strong>
          </div>
          <div>
            <label>Attendee</label>
            <strong>{item.attendee || buyer}</strong>
          </div>
          <div>
            <label>Booked by</label>
            <strong>{buyer}</strong>
          </div>
        </div>
      </div>

      <div className="ticket-stub">
        <div>
          <label>Section</label>
          <strong className="stub-big">{item.section}</strong>
        </div>
        <div className="stub-pair">
          <div>
            <label>Row</label>
            <strong>{item.row}</strong>
          </div>
          <div>
            <label>Seat</label>
            <strong>{item.number}</strong>
          </div>
        </div>
        <span className="ticket-price">{formatINR(item.price)}</span>
        {/* QR code, ticket number and USED / EXPIRED stamp, all from the server */}
        <TicketQr bookingId={booking._id} index={index} />
      </div>
    </article>
  );
}