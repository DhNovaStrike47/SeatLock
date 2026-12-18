import { useCallback, useState } from "react";
import DeadlineTimer from "./DeadlineTimer.jsx";
import PosterImage from "./PosterImage.jsx";
import PosterLightbox from "./PosterLightbox.jsx";
import { buildMapUrl, formatDateTime, posterUrl } from "../api/client";

export default function ShowBanner({ show }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const poster = posterUrl(show);

  return (
    <section className={`banner ${poster ? "has-poster" : ""}`} style={{ "--accent": show.accent || "#6366f1" }}>
      {poster && (
        <div className="banner-art" aria-hidden="true">
          <PosterImage src={poster} />
        </div>
      )}

      <div className="banner-info">
        <h2>{show.title}</h2>
        <p className="banner-artist">{show.artist}</p>
        {show.coArtist && <p className="banner-co">with {show.coArtist}</p>}
        <p>📅 {formatDateTime(show.startsAt)}</p>
        <p>
          📍 {show.venueName}, {show.address}, {show.city}
        </p>
        {show.description && <p className="banner-desc">{show.description}</p>}
      </div>

      <div className="banner-side">
        <div className="banner-btns">
          {poster && (
            <button type="button" className="btn small ghost map-btn" onClick={() => setOpen(true)}>
              🖼️ View poster
            </button>
          )}
          <a className="btn small ghost map-btn" href={buildMapUrl(show)} target="_blank" rel="noopener noreferrer">
            🗺️ Open in Maps
          </a>
        </div>
        <DeadlineTimer show={show} />
        <small className="banner-limit">Up to {show.maxSeatsPerBooking} seats per booking</small>
      </div>

      {open && <PosterLightbox src={poster} title={show.title} onClose={close} />}
    </section>
  );
}