import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api, { errorMessage, formatDateTime, formatINR, posterUrl } from "../api/client";
import useFavorites from "../hooks/useFavorites";
import useOffer from "../hooks/useOffer";
import Splash from "../components/Splash.jsx";
import Landing from "../components/Landing.jsx";
import DeadlineTimer from "../components/DeadlineTimer.jsx";
import PosterImage from "../components/PosterImage.jsx";
import FavoriteButton from "../components/FavoriteButton.jsx";
import OfferBanner from "../components/OfferBanner.jsx";
import Toast from "../components/Toast.jsx";

const CHIP = {
  open: ["Booking open", "open"],
  upcoming: ["Opens soon", "upcoming"],
  closed: ["Booking closed", "closed"],
  cancelled: ["Cancelled", "closed"],
};

const EMPTY = [];
const OPEN_DELAY = 280; // ms to wait for a second tap before opening a concert

const norm = (s) => String(s || "").trim().toLowerCase();
const countryOf = (s) => s.country || "India";

// Date filters used by the footer links ("#/?when=weekend")
const WHEN_LABEL = { today: "Today", tomorrow: "Tomorrow", weekend: "This weekend", saturday: "Saturday", sunday: "Sunday" };
function inWhen(startsAt, when) {
  if (!when) return true;
  const DAY = 86400000;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const today = startOfDay(now);
  const dow = now.getDay(); // 0 = Sunday ... 6 = Saturday
  const day = startOfDay(new Date(startsAt));
  const sat = today + ((6 - dow + 7) % 7) * DAY; // the next Saturday (today if it is Saturday)
  const sun = today + ((7 - dow) % 7) * DAY; // the next Sunday (today if it is Sunday)
  if (when === "today") return day === today;
  if (when === "tomorrow") return day === today + DAY;
  if (when === "saturday") return day === sat;
  if (when === "sunday") return day === sun;
  if (when === "weekend") return dow === 0 ? day === today : day === sat || day === sun;
  return true;
}
const seatsLeft = (s) => Math.max(0, s.totalSeats - (s.stats?.sold || 0) - (s.stats?.held || 0));
const priceFrom = (s) => {
  const prices = (s.layout || []).map((g) => g.price);
  return prices.length ? Math.min(...prices) : 0;
};

// [[key, label], ...] with one entry per spelling, sorted by name ("india" and "India" are the same)
function options(list, pick) {
  const seen = new Map();
  for (const item of list) {
    const label = String(pick(item) || "").trim();
    if (label && !seen.has(norm(label))) seen.set(norm(label), label);
  }
  return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
}

function ConcertCard({ show: s, saved, burst, onOpen, onToggle }) {
  const [chipText, chipClass] = CHIP[s.bookingStatus] || ["", ""];
  const poster = posterUrl(s);
  const from = priceFrom(s);

  return (
    <article className="concert-card" style={{ "--accent": s.accent }}>
      <div className={`concert-hero ${poster ? "has-art" : ""}`}>
        {poster && (
          <div className="concert-art" aria-hidden="true">
            <PosterImage src={poster} />
          </div>
        )}
        {from > 0 && <span className="concert-from">from {formatINR(from)}</span>}
        {!poster && <span className="concert-emoji">🎤</span>}
        <h3>{s.title}</h3>
        <p>
          {s.artist}
          {s.coArtist && <span className="co-line"> · with {s.coArtist}</span>}
        </p>
      </div>

      <div className="concert-body">
        <span>📅 {formatDateTime(s.startsAt)}</span>
        <span>
          📍 {s.venueName}, {s.city}, {countryOf(s)}
        </span>
        <DeadlineTimer show={s} compact />
        <div className="concert-foot">
          <span className={`chip-status ${chipClass}`}>{chipText}</span>
          <span>{seatsLeft(s).toLocaleString("en-IN")} seats left</span>
        </div>
      </div>

      {/* link and heart are siblings: a button inside a link does not work in every browser */}
      <a className="concert-link" href={`#/show/${s.showId}`} onClick={(e) => onOpen(e, s)} aria-label={`Open ${s.title}`} />
      <FavoriteButton active={saved} onToggle={() => onToggle(s.showId)} label={s.title} />
      {burst?.id === s.showId && (
        <span key={burst.n} className="heart-burst" aria-hidden="true">
          ♥
        </span>
      )}
    </article>
  );
}

export default function ShowsPage({ user, onRequireLogin }) {
  const [shows, setShows] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all"); // "all" | "saved"
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [when, setWhen] = useState(""); // "" | today | tomorrow | weekend | saturday | sunday
  const [notice, setNotice] = useState(null);
  const [burst, setBurst] = useState(null); // { id, n } the card showing the heart animation
  const pending = useRef({ id: null, timer: null });
  const concertsRef = useRef(null);

  const closeNotice = useCallback(() => setNotice(null), []);
  const onFavError = useCallback((text) => setNotice({ type: "error", text }), []);
  const fav = useFavorites(user, onRequireLogin, onFavError);
  const [offer] = useOffer(user);

  const flash = useCallback((id) => {
    setBurst({ id, n: Date.now() });
    setTimeout(() => setBurst((b) => (b && b.id === id ? null : b)), 950);
  }, []);

  useEffect(() => {
    api
      .get("/shows")
      .then(({ data }) => setShows(data.shows))
      .catch((err) => {
        setError(errorMessage(err));
        setShows([]);
      });
  }, []);

  useEffect(() => {
    if (!user) setTab("all"); // a guest has no saved list
  }, [user]);

  // Footer links such as "#/?city=mumbai", "#/?country=india" or "#/?q=venue name" apply a filter here
  useEffect(() => {
    function applyHashFilters() {
      const query = window.location.hash.split("?")[1];
      if (!query) return;
      const params = new URLSearchParams(query);
      if (!["country", "city", "q", "when"].some((k) => params.has(k))) return;
      setTab("all");
      setCountry(norm(params.get("country")));
      setCity(norm(params.get("city")));
      setQ(params.get("q") || "");
      setWhen(WHEN_LABEL[params.get("when")] ? params.get("when") : "");
      setTimeout(() => {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        concertsRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }, 60);
    }
    applyHashFilters();
    window.addEventListener("hashchange", applyHashFilters);
    return () => window.removeEventListener("hashchange", applyHashFilters);
  }, []);

  useEffect(() => {
    const p = pending.current;
    return () => clearTimeout(p.timer);
  }, []);

  const loading = shows === null;
  const list = shows ?? EMPTY;
  const countries = useMemo(() => options(list, countryOf), [list]);
  const cities = useMemo(
    () => options(list.filter((s) => !country || norm(countryOf(s)) === country), (s) => s.city),
    [list, country]
  );

 

  function explore() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    concertsRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // One tap opens the concert (after a short wait), a second tap on the same card saves it
  function onCardClick(e, show) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let "open in new tab" work
    e.preventDefault();
    const p = pending.current;

    if (p.timer && p.id === show.showId) {
      clearTimeout(p.timer);
      p.timer = null;
      p.id = null;
      fav.save(show.showId).then((ok) => ok && flash(show.showId));
      return;
    }

    clearTimeout(p.timer);
    p.id = show.showId;
    p.timer = setTimeout(() => {
      p.timer = null;
      p.id = null;
      window.location.hash = `#/show/${show.showId}`;
    }, OPEN_DELAY);
  }

  const query = norm(q);
  const visible = list.filter(
    (s) =>
      (tab === "all" || fav.has(s.showId)) &&
      (!country || norm(countryOf(s)) === country) &&
      (!city || norm(s.city) === city) &&
      inWhen(s.startsAt, when) &&
      (!query || [s.title, s.artist, s.coArtist, s.venueName, s.city].some((v) => norm(v).includes(query)))
  );
  const savedCount = list.filter((s) => fav.has(s.showId)).length;
  const filtered = Boolean(country || city || query || when);

  function openSaved() {
    if (!user) {
      onRequireLogin?.("Log in to see your saved concerts");
      return;
    }
    setTab("saved");
  }

  function clearFilters() {
    setQ("");
    setCountry("");
    setCity("");
    setWhen("");
  }

  return (
    <main>
      <Toast notice={notice} onClose={closeNotice} />

            {!user && <Landing onExplore={explore} onRequireLogin={onRequireLogin} />}

      <section className="concerts-section" ref={concertsRef}>
        <OfferBanner offer={offer} />

        <div className="list-head">
          <h2 className="page-title">Upcoming concerts</h2>
          {!loading && (
            <span className="muted small result-count">
              {visible.length} concert{visible.length === 1 ? "" : "s"} · Tip: double-tap a concert to save it ♥
            </span>
          )}
        </div>
        {error && <div className="closed-note">{error}</div>}

        <div className="filters">
          <div className="view-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={tab === "all" ? "on" : ""}
              onClick={() => setTab("all")}
            >
              All concerts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "saved"}
              className={tab === "saved" ? "on" : ""}
              onClick={openSaved}
            >
              ♥ Saved{user && savedCount ? ` (${savedCount})` : ""}
            </button>
          </div>

          <input
            className="input filter-search"
            type="search"
            placeholder="Search artist, concert or venue"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />

          <select
            className="input filter-select"
            aria-label="Country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setCity(""); // the city list changes with the country
            }}
          >
            <option value="">All countries</option>
            {countries.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            className="input filter-select"
            aria-label="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            disabled={cities.length === 0}
          >
            <option value="">All cities</option>
            {cities.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          {when && (
            <button type="button" className="btn small ghost" onClick={() => setWhen("")} title="Remove the date filter">
              📅 {WHEN_LABEL[when]} ✕
            </button>
          )}
          {filtered && (
            <button type="button" className="btn small ghost" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <Splash inline text="Loading concerts..." />
        ) : visible.length === 0 && !error ? (
          <div className="empty-page">
            <div className="empty-icon">{tab === "saved" ? "♥" : "🎶"}</div>
            {list.length === 0 ? (
              <p>No concerts are on sale right now. Please check back soon.</p>
            ) : tab === "saved" && savedCount === 0 ? (
              <p>You have no saved concerts yet. Tap the heart on a concert to save it.</p>
            ) : (
              <>
                <p>No concerts match your filters.</p>
                <button className="btn primary link-btn-block" onClick={clearFilters}>
                  Clear filters
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="concerts">
            {visible.map((s) => (
              <ConcertCard
                key={s.showId}
                show={s}
                saved={fav.has(s.showId)}
                burst={burst}
                onOpen={onCardClick}
                onToggle={fav.toggle}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}