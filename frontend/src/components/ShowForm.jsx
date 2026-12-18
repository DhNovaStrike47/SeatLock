import { useEffect, useRef, useState } from "react";
import Spinner from "./Spinner.jsx";
import { buildMapUrl, toLocalInput } from "../api/client";
import { prepareImage } from "../utils/imageTools.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const COUNTRIES = [
  "India", "United States", "United Kingdom", "United Arab Emirates", "Singapore", "Australia", "Canada",
  "Germany", "France", "Japan", "South Korea", "Malaysia", "Thailand", "Sri Lanka", "Nepal", "Bangladesh",
  "Saudi Arabia", "Qatar", "South Africa", "New Zealand", "Italy", "Spain", "Netherlands",
];
const toIso = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

export function emptyForm() {
  const start = new Date(Date.now() + 30 * 24 * 3600 * 1000);
  start.setHours(19, 0, 0, 0);
  return {
    title: "",
    artist: "",
    coArtist: "",
    description: "",
    accent: "#6366f1",
    startsAt: toLocalInput(start),
    venueName: "",
    address: "",
    city: "",
    country: "India",
    mapUrl: "",
    bookingOpensAt: toLocalInput(new Date()),
    bookingDeadline: toLocalInput(new Date(start.getTime() - 2 * 3600 * 1000)),
    maxSeatsPerBooking: 6,
    status: "published",
    layout: [
      { prefix: "A", count: 2, rows: 10, seatsPerRow: 20, price: 5000 },
      { prefix: "B", count: 4, rows: 12, seatsPerRow: 20, price: 3000 },
    ],
  };
}

export function formFromShow(show) {
  return {
    title: show.title,
    artist: show.artist,
    coArtist: show.coArtist || "",
    description: show.description || "",
    accent: show.accent || "#6366f1",
    startsAt: toLocalInput(show.startsAt),
    venueName: show.venueName,
    address: show.address,
    city: show.city,
    country: show.country || "India",
    mapUrl: show.mapUrl && show.mapUrl.includes("google.com/maps/search") ? "" : show.mapUrl || "",
    bookingOpensAt: toLocalInput(show.bookingOpensAt),
    bookingDeadline: toLocalInput(show.bookingDeadline),
    maxSeatsPerBooking: show.maxSeatsPerBooking,
    status: show.status,
    layout: show.layout || [],
  };
}

export default function ShowForm({ initial, editing, existingImage = "", busy, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  // letters that already exist keep their name; the total is compared with the saved capacity
  const [locked] = useState(() => new Set(editing ? initial.layout.map((g) => g.prefix) : []));
  const [initialTotal] = useState(() =>
    editing ? initial.layout.reduce((s, g) => s + g.count * g.rows * g.seatsPerRow, 0) : 0
  );

  const [image, setImage] = useState(null); // { blob, url } chosen in this form
  const [removeImage, setRemoveImage] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgError, setImgError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  // free the preview address when the picture changes or the form closes
  useEffect(
    () => () => {
      if (image?.url) URL.revokeObjectURL(image.url);
    },
    [image]
  );

  const preview = image?.url || (!removeImage ? existingImage : "");

  async function pick(file) {
    if (!file) return;
    setImgError("");
    setImgBusy(true);
    try {
      const blob = await prepareImage(file);
      setImage({ blob, url: URL.createObjectURL(blob) });
      setRemoveImage(false);
    } catch (err) {
      setImgError(err.message);
    } finally {
      setImgBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setGroup = (i, key, value) =>
    setForm((f) => ({ ...f, layout: f.layout.map((g, idx) => (idx === i ? { ...g, [key]: value } : g)) }));
  const addGroup = () =>
    setForm((f) => {
      const used = new Set(f.layout.map((g) => g.prefix));
      const prefix = LETTERS.find((l) => !used.has(l)) || "Z";
      return { ...f, layout: [...f.layout, { prefix, count: 2, rows: 10, seatsPerRow: 20, price: 2000 }] };
    });
  const removeGroup = (i) => setForm((f) => ({ ...f, layout: f.layout.filter((_, idx) => idx !== i) }));

  const totalSeats = form.layout.reduce(
    (sum, g) => sum + (Number(g.count) || 0) * (Number(g.rows) || 0) * (Number(g.seatsPerRow) || 0),
    0
  );

  function submit(e) {
    e.preventDefault();
    const imageChange = image ? { blob: image.blob } : removeImage && existingImage ? { remove: true } : null;
    onSubmit(
      {
        ...form,
        startsAt: toIso(form.startsAt),
        bookingOpensAt: toIso(form.bookingOpensAt),
        bookingDeadline: toIso(form.bookingDeadline),
        maxSeatsPerBooking: Number(form.maxSeatsPerBooking),
        layout: form.layout.map((g) => ({
          prefix: String(g.prefix).toUpperCase(),
          count: Number(g.count),
          rows: Number(g.rows),
          seatsPerRow: Number(g.seatsPerRow),
          price: Number(g.price),
        })),
      },
      imageChange
    );
  }

  const hasPlace = form.venueName || form.address || form.city;

  return (
    <form className="admin-card" onSubmit={submit}>
      <h2>{editing ? "Edit concert" : "New concert"}</h2>

      <div className="form-grid">
        <label className="field">
          Concert title *
          <input className="input" value={form.title} onChange={set("title")} maxLength={100} required />
        </label>
        <label className="field">
          Artist *
          <input className="input" value={form.artist} onChange={set("artist")} maxLength={100} required />
        </label>
        <label className="field wide">
          Co-artist(s)
          <input
            className="input"
            value={form.coArtist}
            onChange={set("coArtist")}
            maxLength={150}
            placeholder="Optional, e.g. DJ Nova, The Midnight Band"
          />
        </label>
        <label className="field wide">
          Description
          <textarea className="input" rows={2} value={form.description} onChange={set("description")} maxLength={1000} />
        </label>

        {/* ---------- concert image ---------- */}
        <div className="field wide">
          <span>Concert image (poster or banner)</span>
          <div
            className={`drop ${dragOver ? "over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              pick(e.dataTransfer.files?.[0]);
            }}
          >
            <div className="poster-preview" style={{ "--accent": form.accent }}>
              {preview ? <img src={preview} alt="Concert image preview" /> : <span className="pp-empty">🖼️ No image yet</span>}
              <div className="pp-text">
                <strong>{form.title || "Concert title"}</strong>
                <span>{form.artist || "Artist"}</span>
              </div>
            </div>

            <div className="drop-side">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => pick(e.target.files?.[0])}
              />
              <div className="drop-btns">
                <button type="button" className="btn small ghost" onClick={() => fileRef.current?.click()} disabled={imgBusy || busy}>
                  {imgBusy ? <><Spinner /> Processing...</> : preview ? "Change image" : "Choose image"}
                </button>
                {preview && (
                  <button
                    type="button"
                    className="btn small ghost danger"
                    disabled={imgBusy || busy}
                    onClick={() => {
                      setImage(null);
                      setRemoveImage(true);
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="muted small">
                Drag a picture here or choose one. Wide images (16:9, at least 1200 px) look best. JPG, PNG or WebP;
                large photos are resized automatically. It is saved when you save the concert.
              </p>
              {imgError && <p className="img-error">{imgError}</p>}
            </div>
          </div>
        </div>

        <label className="field">
          Concert date and time *
          <input className="input" type="datetime-local" value={form.startsAt} onChange={set("startsAt")} required />
        </label>
        <label className="field">
          Ticket colour
          <input className="input color" type="color" value={form.accent} onChange={set("accent")} />
        </label>

        <label className="field">
          Venue name *
          <input className="input" value={form.venueName} onChange={set("venueName")} maxLength={100} required />
        </label>
        <label className="field">
          Address *
          <input className="input" value={form.address} onChange={set("address")} maxLength={200} required />
        </label>
        <label className="field">
          City *
          <input className="input" value={form.city} onChange={set("city")} maxLength={60} required />
        </label>
        <label className="field">
          Country *
          <input className="input" list="country-list" value={form.country} onChange={set("country")} maxLength={60} required />
          <datalist id="country-list">
            {COUNTRIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="field wide">
          Custom map link (optional, otherwise Google Maps search is used)
          <input className="input" value={form.mapUrl} onChange={set("mapUrl")} placeholder="https://maps.app.goo.gl/..." />
        </label>
        {hasPlace && (
          <a className="btn small ghost map-btn" href={buildMapUrl(form)} target="_blank" rel="noopener noreferrer">
            🗺️ Check this place on the map
          </a>
        )}

        <label className="field">
          Booking opens *
          <input className="input" type="datetime-local" value={form.bookingOpensAt} onChange={set("bookingOpensAt")} required />
        </label>
        <label className="field">
          Booking deadline * (no holds or payments after this)
          <input className="input" type="datetime-local" value={form.bookingDeadline} onChange={set("bookingDeadline")} required />
        </label>
        <label className="field">
          Max seats per booking
          <input className="input" type="number" min="1" max="10" value={form.maxSeatsPerBooking} onChange={set("maxSeatsPerBooking")} required />
        </label>
        <label className="field">
          Status
          <select className="input" value={form.status} onChange={set("status")}>
            <option value="draft">Draft (hidden)</option>
            <option value="published">Published</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </div>

      <h3 className="form-subtitle">Seating capacity and prices</h3>
      <p className="muted small">
        Each row below is one tier (a letter) with several sections: tier A with 4 sections makes A1, A2, A3, A4.
        {editing &&
          " You can add tiers, sections, rows and seats at any time. Seats can only be removed while they are unsold."}
      </p>
      <div className="group-head">
        <span>Letter</span><span>Sections</span><span>Rows</span><span>Seats/row</span><span>Price ₹</span><span />
      </div>
      {form.layout.map((g, i) => (
        <div className="group-row" key={i}>
          <input
            className="input"
            value={g.prefix}
            maxLength={1}
            readOnly={locked.has(g.prefix)}
            title={locked.has(g.prefix) ? "An existing tier keeps its letter" : ""}
            onChange={(e) => setGroup(i, "prefix", e.target.value.toUpperCase())}
            required
          />
          <input className="input" type="number" min="1" max="50" value={g.count} onChange={(e) => setGroup(i, "count", e.target.value)} required />
          <input className="input" type="number" min="1" max="50" value={g.rows} onChange={(e) => setGroup(i, "rows", e.target.value)} required />
          <input className="input" type="number" min="1" max="60" value={g.seatsPerRow} onChange={(e) => setGroup(i, "seatsPerRow", e.target.value)} required />
          <input className="input" type="number" min="1" value={g.price} onChange={(e) => setGroup(i, "price", e.target.value)} required />
          <button type="button" className="btn small ghost" onClick={() => removeGroup(i)} disabled={form.layout.length <= 1} aria-label="Remove tier">
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="btn small ghost add-group" onClick={addGroup} disabled={form.layout.length >= 26}>
        + Add tier
      </button>

      <div className="total-seats">
        Total seats: <strong>{totalSeats.toLocaleString("en-IN")}</strong>
        {editing && totalSeats !== initialTotal && (
          <span className={`seat-diff ${totalSeats > initialTotal ? "up" : "down"}`}>
            {totalSeats > initialTotal ? "+" : "−"}
            {Math.abs(totalSeats - initialTotal).toLocaleString("en-IN")} seats
          </span>
        )}
      </div>

      <div className="form-actions">
        <button className="btn primary" type="submit" disabled={busy || imgBusy}>
          {busy ? <><Spinner /> {editing ? "Saving..." : "Creating seats..."}</> : editing ? "Save changes" : "Create concert"}
        </button>
        <button className="btn ghost" type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}