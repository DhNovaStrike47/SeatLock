import { useEffect, useMemo, useState } from "react";
import api from "../api/client";
import Logo from "./Logo.jsx";
import { INFO_PAGES, SOCIALS } from "../utils/siteInfo";

const norm = (s) => String(s || "").trim().toLowerCase();
const countryOf = (s) => s.country || "India";
const label = (slug) => INFO_PAGES.find((p) => p.slug === slug).label;

// the "Concerts this week" row: each link opens the concerts page with a date filter
const THIS_WEEK = [
  ["today", "Concerts Today"],
  ["tomorrow", "Concerts Tomorrow"],
  ["weekend", "Concerts This Weekend"],
  ["saturday", "Concerts Saturday"],
  ["sunday", "Concerts Sunday"],
].map(([k, l]) => [k, l, `#/?when=${k}`]);

// [[key, label, count], ...] one entry per spelling, most concerts first
function tally(list, pick, max) {
  const seen = new Map();
  for (const item of list) {
    const text = String(pick(item) || "").trim();
    if (!text) continue;
    const key = norm(text);
    const row = seen.get(key) || [key, text, 0];
    row[2] += 1;
    seen.set(key, row);
  }
  return [...seen.values()].sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1])).slice(0, max);
}

function Icon({ name }) {
  const p = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  if (name === "instagram")
    return (
      <svg {...p}>
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  if (name === "twitter")
    return (
      <svg {...p}>
        <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
      </svg>
    );
  if (name === "linkedin")
    return (
      <svg {...p}>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </svg>
    );
  return (
    <svg {...p}>
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <polygon points="10 15 15 12 10 9" />
    </svg>
  );
}

function GoogleG() {
  return (
    <svg width="22" height="22" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" />
      <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" />
    </svg>
  );
}

// A row of links with thin dividers between them (like "Events by type" on big ticketing sites)
function LinkRow({ title, items }) {
  if (!items.length) return null;
  return (
    <div className="sf-row">
      <h3 className="sf-row-title">{title}</h3>
      <ul className="sf-inline">
        {items.map(([key, text, href]) => (
          <li key={key}>
            <a href={href}>{text}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Page({ slug }) {
  return <a href={`#/${slug}`}>{label(slug)}</a>;
}

export default function Footer({ phase = "" }) {
  const [shows, setShows] = useState([]);

  // the city / country / venue links come from the real concerts, so they stay up to date
  useEffect(() => {
    let alive = true;
    api
      .get("/shows")
      .then(({ data }) => alive && setShows(data.shows || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const cities = useMemo(
    () => tally(shows, (s) => s.city, 12).map(([k, l]) => [k, `Concerts in ${l}`, `#/?city=${encodeURIComponent(k)}`]),
    [shows]
  );
  const countries = useMemo(
    () => tally(shows, countryOf, 8).map(([k, l]) => [k, `Concerts in ${l}`, `#/?country=${encodeURIComponent(k)}`]),
    [shows]
  );
  const venues = useMemo(
    () => tally(shows, (s) => s.venueName, 10).map(([k, l]) => [k, l, `#/?q=${encodeURIComponent(l)}`]),
    [shows]
  );

  const toTop = () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  // Google's "preferred sources" page for this website
  const googleFav = `https://www.google.com/preferences/source?q=${encodeURIComponent(window.location.hostname)}`;

  return (
    <footer className={`site-footer ${phase ? `enter-${phase}` : ""}`}>
      <div className="sf-seo">
        <div className="sf-wrap">
          <LinkRow title="Concerts this week" items={THIS_WEEK} />
          <LinkRow title="Concerts by city" items={cities} />
          <LinkRow title="Concerts by country" items={countries} />
          <LinkRow title="Top venues" items={venues} />
        </div>
      </div>

      <div className="sf-main">
        <div className="sf-wrap sf-grid">
          <div className="sf-brand">
            <a href="#/" aria-label="SeatLock home" className="sf-logo">
              <Logo size="md" />
            </a>
            <div className="sf-follow">Follow us on</div>
            <div className="sf-social">
              {SOCIALS.map((s) => (
                <a key={s.name} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.name} title={s.name}>
                  <Icon name={s.icon} />
                </a>
              ))}
            </div>
            <p className="sf-google">Prefer to see SeatLock in your Google results?</p>
            <a className="sf-google-btn" href={googleFav} target="_blank" rel="noopener noreferrer">
              <GoogleG />
              Add to favorites
            </a>
          </div>

          <nav className="sf-col" aria-label="Company">
            <Page slug="about" />
            <Page slug="contact" />
            <Page slug="blogs" />
            <Page slug="brand" />
          </nav>

          <nav className="sf-col" aria-label="Legal">
            <Page slug="privacy" />
            <Page slug="terms" />
            <Page slug="refunds" />
          </nav>

          <nav className="sf-col" aria-label="Partners">
            <Page slug="organisers" />
            <Page slug="sponsors" />
          </nav>

          <div className="sf-apps" aria-label="Mobile apps">
            <div className="sf-badge" role="img" aria-label="App Store, coming soon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="5" y="2" width="14" height="20" rx="3" />
                <line x1="12" y1="18" x2="12.01" y2="18" />
              </svg>
              <span>
                <small>Coming soon on the</small>
                <b>App Store</b>
              </span>
            </div>
            <div className="sf-badge" role="img" aria-label="Google Play, coming soon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="6 3 20 12 6 21" />
              </svg>
              <span>
                <small>COMING SOON ON</small>
                <b>Google Play</b>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="sf-bar">
        <div className="sf-wrap sf-bar-in">
          <span>© {new Date().getFullYear()} SeatLock. All rights reserved.</span>
          <button type="button" className="sf-top" onClick={toTop}>
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  );
}