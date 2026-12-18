import crypto from "crypto";
import Show from "../models/Show.js";
import Seat from "../models/Seat.js";
import Booking from "../models/Booking.js";
import { HttpError } from "../middleware/errorHandler.js";

const maxSeatsPerShow = () => Number(process.env.MAX_SEATS_PER_SHOW) || 60000;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

// ---------- views ----------

export function buildMapUrl({ venueName, address, city, country, mapUrl }) {
  if (mapUrl) return mapUrl;
  const query = [venueName, address, city, country].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function bookingStatus(show, now = new Date()) {
  if (show.status === "cancelled") return "cancelled";
  if (show.status !== "published") return "draft";
  if (now < new Date(show.bookingOpensAt)) return "upcoming";
  if (now >= new Date(show.bookingDeadline)) return "closed";
  return "open";
}

export function showView(show) {
  const s = typeof show.toObject === "function" ? show.toObject() : show;
  delete s.__v;
  delete s.imageData; // the picture itself is served by GET /api/shows/:showId/image
  delete s.imageType;
  return { ...s, mapUrl: buildMapUrl(s), bookingStatus: bookingStatus(s) };
}

// ---------- the booking rule: used by holds and by payments ----------

export async function getOpenShow(showId) {
  const show = await Show.findOne({ showId });
  if (!show || show.status === "draft") throw new HttpError(404, "Concert not found");

  const state = bookingStatus(show);
  if (state === "cancelled") throw new HttpError(403, "This concert has been cancelled");
  if (state === "upcoming") throw new HttpError(403, "Booking for this concert has not opened yet");
  if (state === "closed") throw new HttpError(403, "Booking for this concert has closed");
  return show;
}

// ---------- validation ----------

function text(value, name, { max, required = true }) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) {
    if (required) throw new HttpError(400, `${name} is required`);
    return "";
  }
  if (v.length > max) throw new HttpError(400, `${name} must be at most ${max} characters`);
  return v;
}

function date(value, name) {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) throw new HttpError(400, `${name} is not a valid date`);
  return d;
}

function whole(value, name, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, `${name} must be a whole number from ${min} to ${max}`);
  }
  return n;
}

export function parseDetails(body = {}, { requireFuture = false } = {}) {
  const startsAt = date(body.startsAt, "Concert date and time");
  if (requireFuture && startsAt <= new Date()) {
    throw new HttpError(400, "The concert date must be in the future");
  }
  const bookingOpensAt = body.bookingOpensAt ? date(body.bookingOpensAt, "Booking opening time") : new Date();
  const bookingDeadline = date(body.bookingDeadline, "Booking deadline");
  if (bookingOpensAt >= bookingDeadline) {
    throw new HttpError(400, "Booking must open before the booking deadline");
  }
  if (bookingDeadline > startsAt) {
    throw new HttpError(400, "The booking deadline must be on or before the concert start");
  }

  const mapUrl = typeof body.mapUrl === "string" ? body.mapUrl.trim() : "";
  if (mapUrl && (mapUrl.length > 500 || !/^https?:\/\/\S+$/i.test(mapUrl))) {
    throw new HttpError(400, "Map link must be a valid http(s) link");
  }

  const accent = body.accent || "#6366f1";
  if (!HEX_COLOR.test(accent)) throw new HttpError(400, "Colour must look like #6366f1");

  const status = body.status || "draft";
  if (!["draft", "published", "cancelled"].includes(status)) throw new HttpError(400, "Invalid status");

  return {
    title: text(body.title, "Title", { max: 100 }),
    artist: text(body.artist, "Artist", { max: 100 }),
    coArtist: text(body.coArtist, "Co-artist", { max: 150, required: false }),
    description: text(body.description, "Description", { max: 1000, required: false }),
    accent,
    startsAt,
    venueName: text(body.venueName, "Venue name", { max: 100 }),
    address: text(body.address, "Address", { max: 200 }),
    city: text(body.city, "City", { max: 60 }),
    country: text(body.country, "Country", { max: 60 }),
    mapUrl,
    bookingOpensAt,
    bookingDeadline,
    maxSeatsPerBooking: whole(body.maxSeatsPerBooking ?? 6, "Seats per booking", 1, 10),
    status,
  };
}

export function parseLayout(layout) {
  if (!Array.isArray(layout) || layout.length < 1 || layout.length > 26) {
    throw new HttpError(400, "Add between 1 and 26 section groups");
  }
  const seen = new Set();
  let totalSeats = 0;

  const clean = layout.map((g, i) => {
    const prefix = String(g?.prefix ?? "").trim().toUpperCase();
    if (!/^[A-Z]$/.test(prefix)) throw new HttpError(400, `Group ${i + 1}: use one letter A to Z`);
    if (seen.has(prefix)) throw new HttpError(400, `Letter ${prefix} is used twice`);
    seen.add(prefix);

    const group = {
      prefix,
      count: whole(g.count, `Group ${prefix}: sections`, 1, 50),
      rows: whole(g.rows, `Group ${prefix}: rows`, 1, 50),
      seatsPerRow: whole(g.seatsPerRow, `Group ${prefix}: seats per row`, 1, 60),
      price: whole(g.price, `Group ${prefix}: price`, 1, 100000),
    };
    totalSeats += group.count * group.rows * group.seatsPerRow;
    return group;
  });

  if (totalSeats > maxSeatsPerShow()) {
    throw new HttpError(400, `A concert can have at most ${maxSeatsPerShow()} seats (you entered ${totalSeats})`);
  }
  return { layout: clean, totalSeats };
}

// ---------- create / update ----------

// Every seat of a layout, one at a time (used to create a concert and to change its capacity)
function* seatDocs(showId, layout) {
  for (const g of layout) {
    for (let block = 1; block <= g.count; block++) {
      const section = `${g.prefix}${block}`;
      for (let row = 1; row <= g.rows; row++) {
        for (let number = 1; number <= g.seatsPerRow; number++) {
          yield { showId, label: `${section}-${row}-${number}`, section, row, number, price: g.price };
        }
      }
    }
  }
}

async function generateSeats(show) {
  const BATCH = 5000;
  let batch = [];
  for (const doc of seatDocs(show.showId, show.layout)) {
    batch.push(doc);
    if (batch.length === BATCH) {
      await Seat.insertMany(batch, { ordered: false });
      batch = [];
    }
  }
  if (batch.length) await Seat.insertMany(batch, { ordered: false });
}

export async function createShow({ body, userId }) {
  const details = parseDetails(body, { requireFuture: true });
  const { layout, totalSeats } = parseLayout(body.layout);
  const showId = `show-${crypto.randomBytes(4).toString("hex")}`;
  const wantedStatus = details.status;

  // Stay a draft while seats are being created, so nobody sees half a venue
  const show = await Show.create({
    ...details,
    status: "draft",
    layout,
    totalSeats,
    showId,
    createdBy: String(userId),
  });

  try {
    await generateSeats(show);
    show.status = wantedStatus;
    await show.save();
  } catch (err) {
    await Seat.deleteMany({ showId });
    await Show.deleteOne({ _id: show._id });
    throw err;
  }
  return show;
}

export async function updateShow(showId, body) {
  const details = parseDetails(body); // seat capacity is changed separately, by updateLayout
  const show = await Show.findOneAndUpdate({ showId }, { $set: details }, { new: true });
  if (!show) throw new HttpError(404, "Concert not found");
  return show;
}

/**
 * Change the seat capacity of an existing concert.
 * The database is the source of truth: the new layout is compared with the seats that exist.
 * - missing seats are added (always safe)
 * - prices change for seats that are not sold
 * - seats that are no longer needed are removed, but ONLY if every one of them is still free
 * Running it again after a failure simply finishes the job.
 */
export async function updateLayout(showId, layoutInput) {
  const show = await Show.findOne({ showId });
  if (!show) throw new HttpError(404, "Concert not found");
  if (show.status === "cancelled") throw new HttpError(400, "A cancelled concert cannot be changed");

  const { layout: next } = parseLayout(layoutInput);
  const oldPrices = new Map(show.layout.map((g) => [g.prefix, g.price]));

  const rows = await Seat.find({ showId }).select("label status -_id").lean();
  const existing = new Set(rows.map((s) => s.label));

  const wanted = new Set();
  const missing = [];
  for (const doc of seatDocs(showId, next)) {
    wanted.add(doc.label);
    if (!existing.has(doc.label)) missing.push(doc);
  }

  const extra = rows.filter((s) => !wanted.has(s.label));
  const inUse = extra.filter((s) => s.status !== "available");
  if (inUse.length) {
    const sample = inUse
      .slice(0, 3)
      .map((s) => s.label)
      .join(", ");
    throw new HttpError(
      409,
      `${inUse.length} seat(s) you want to remove are already held or sold (for example ${sample}). Keep them, or try again when they are free.`
    );
  }

  // 1) add the new seats
  for (let i = 0; i < missing.length; i += 5000) {
    await Seat.insertMany(missing.slice(i, i + 5000), { ordered: false });
  }

  // 2) new prices for every seat that is not sold yet (bookings keep the price they were made at)
  for (const g of next) {
    if (oldPrices.get(g.prefix) !== g.price) {
      await Seat.updateMany(
        { showId, section: { $regex: `^${g.prefix}\\d+$` }, status: { $ne: "sold" } },
        { $set: { price: g.price } }
      );
    }
  }

  // 3) remove seats that are not needed any more. Each delete only touches seats that are still free,
  //    so a seat someone held a moment ago is never deleted.
  let removed = 0;
  for (let i = 0; i < extra.length; i += 5000) {
    const labels = extra.slice(i, i + 5000).map((s) => s.label);
    const res = await Seat.deleteMany({ showId, label: { $in: labels }, status: "available" });
    removed += res.deletedCount;
  }

  show.layout = next;
  show.totalSeats = await Seat.countDocuments({ showId });
  await show.save();

  return { show, added: missing.length, removed, leftover: extra.length - removed };
}

// ---------- numbers for the admin page and the concert list ----------

export async function statsFor(showIds) {
  const [seatRows, payRows] = await Promise.all([
    Seat.aggregate([
      { $match: { showId: { $in: showIds } } },
      { $group: { _id: { showId: "$showId", status: "$status" }, n: { $sum: 1 } } },
    ]),
    Booking.aggregate([
      { $match: { showId: { $in: showIds }, status: "paid" } },
      { $group: { _id: "$showId", revenue: { $sum: "$amount" }, bookings: { $sum: 1 } } },
    ]),
  ]);

  const stats = {};
  for (const id of showIds) stats[id] = { sold: 0, held: 0, revenue: 0, bookings: 0 };
  for (const r of seatRows) {
    const s = stats[r._id.showId];
    if (s && r._id.status === "sold") s.sold = r.n;
    if (s && r._id.status === "held") s.held = r.n;
  }
  for (const r of payRows) {
    if (stats[r._id]) {
      stats[r._id].revenue = r.revenue;
      stats[r._id].bookings = r.bookings;
    }
  }
  return stats;
}