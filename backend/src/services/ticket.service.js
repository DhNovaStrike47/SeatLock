import crypto from "crypto";
import Booking from "../models/Booking.js";
import Show from "../models/Show.js";
import Admission from "../models/Admission.js";
import { HttpError } from "../middleware/errorHandler.js";

// QR content:  SL1.<bookingId>.<seat position>.<signature>
// Typed number: SL-<last 8 characters of the booking id>-<seat position + 1>
const QR_RE = /^SL1\.([0-9a-f]{24})\.(\d{1,3})\.([A-Za-z0-9_-]{22})$/;
const NO_RE = /^SL-([0-9A-F]{8})-(\d{1,3})$/;

const sign = (bookingId, idx) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(`ticket:${bookingId}:${idx}`).digest("base64url").slice(0, 22);

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export const ticketCode = (bookingId, idx) => `SL1.${bookingId}.${idx}.${sign(String(bookingId), idx)}`;
export const ticketNo = (bookingId, idx) => `SL-${String(bookingId).slice(-8).toUpperCase()}-${idx + 1}`;

// A ticket works until the concert is over: start time plus TICKET_VALID_HOURS_AFTER_START (default 6 hours)
function hoursAfterStart() {
  const raw = process.env.TICKET_VALID_HOURS_AFTER_START;
  const n = raw === undefined || raw === "" ? 6 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 6;
}
export const validUntil = (show) => new Date(new Date(show.startsAt).getTime() + hoursAfterStart() * 3600 * 1000);

const seatLabels = (booking) => (booking.items?.length ? booking.items.map((i) => i.label) : booking.seats || []);
const bad = (result, message) => ({ result, message });

/** The logged-in owner's QR codes for one paid booking, with USED / EXPIRED state. */
export async function ticketsForOwner(bookingId, userId) {
  const booking = await Booking.findOne({ _id: bookingId, userId }).lean();
  if (!booking) throw new HttpError(404, "Booking not found");
  if (booking.status !== "paid") throw new HttpError(409, "Tickets are available after payment");

  const show = await Show.findOne({ showId: booking.showId }).select("startsAt").lean();
  const closesAt = show ? validUntil(show) : null;
  const used = await Admission.find({ bookingId: String(booking._id) }).lean();
  const usedAt = new Map(used.map((a) => [a.idx, a.usedAt]));
  const now = new Date();

  const tickets = seatLabels(booking).map((label, idx) => ({
    idx,
    label,
    code: ticketCode(booking._id, idx),
    ticketNo: ticketNo(booking._id, idx),
    usedAt: usedAt.get(idx) || null,
    state: usedAt.has(idx) ? "used" : closesAt && now > closesAt ? "expired" : "valid",
  }));
  return { tickets, validUntil: closesAt };
}

/** Staff scan: checks the ticket and, if it is good, lets it in exactly once. */
export async function scanTicket({ code, showId, staffId }) {
  const raw = String(code || "").trim();
  let bookingId;
  let idx;

  const qr = QR_RE.exec(raw);
  if (qr) {
    idx = Number(qr[2]);
    if (!safeEqual(qr[3], sign(qr[1], idx))) return bad("invalid", "This QR code is fake or has been edited.");
    bookingId = qr[1];
  } else {
    const no = NO_RE.exec(raw.toUpperCase());
    if (!no) return bad("invalid", "This is not a SeatLock ticket.");
    if (!showId) throw new HttpError(400, "Choose the concert first, then type the ticket number.");
    idx = Number(no[2]) - 1;
    if (idx < 0) return bad("invalid", "This is not a SeatLock ticket.");

    const paid = await Booking.find({ showId, status: "paid" }).select("_id").lean();
    const hits = paid.filter((b) => String(b._id).slice(-8).toUpperCase() === no[1]);
    if (hits.length === 0) return bad("invalid", "No paid ticket with this number for this concert.");
    if (hits.length > 1) return bad("invalid", "Two bookings share this number. Scan the QR code instead.");
    bookingId = String(hits[0]._id);
  }

  const booking = await Booking.findById(bookingId).lean();
  if (!booking) return bad("invalid", "Ticket not found.");
  if (booking.status !== "paid") return bad("invalid", `Not valid: this booking is ${booking.status}.`);

  const labels = seatLabels(booking);
  if (idx >= labels.length) return bad("invalid", "Ticket not found.");

  const show = await Show.findOne({ showId: booking.showId }).select("title startsAt").lean();
  const info = {
    ticket: {
      label: labels[idx],
      attendee: booking.items?.[idx]?.attendee || "",
      concert: show?.title || "",
      ticketNo: ticketNo(booking._id, idx),
    },
  };

  if (showId && booking.showId !== showId) {
    return { result: "wrong_show", message: `This ticket is for "${show?.title || "another concert"}".`, ...info };
  }

  // already used? (checked before expiry, so a used ticket always says "used")
  const earlier = await Admission.findOne({ bookingId, idx }).lean();
  if (earlier) return { result: "used", message: "This ticket was already used.", usedAt: earlier.usedAt, ...info };

  if (show && new Date() > validUntil(show)) {
    return { result: "expired", message: "This ticket has expired. The concert is over.", ...info };
  }

  try {
    await Admission.create({ bookingId, idx, showId: booking.showId, label: labels[idx], usedBy: String(staffId) });
  } catch (err) {
    if (err.code === 11000) {
      // another gate let it in a moment ago
      const again = await Admission.findOne({ bookingId, idx }).lean();
      return { result: "used", message: "This ticket was already used.", usedAt: again?.usedAt || null, ...info };
    }
    throw err;
  }

  const admitted = await Admission.countDocuments({ showId: booking.showId });
  return { result: "ok", message: "Valid ticket. Let them in.", admitted, ...info };
}

/**
 * Adds a `tickets` array to bookings (used by "My bookings").
 * Accepts one booking or an array; returns the same shape.
 * Only paid bookings get tickets; everything else gets an empty array.
 */
export async function withTickets(input) {
  const single = !Array.isArray(input);
  // a Mongoose document must become a plain object first, or { ...b } loses seats and amount
  const list = (single ? [input] : input).map((b) => (b?.toObject ? b.toObject() : b));

  const paid = list.filter((b) => b && b.status === "paid");
  const showIds = [...new Set(paid.map((b) => b.showId))];
  const bookingIds = paid.map((b) => String(b._id));

  const [shows, admissions] = paid.length
    ? await Promise.all([
        Show.find({ showId: { $in: showIds } }).select("showId startsAt").lean(),
        Admission.find({ bookingId: { $in: bookingIds } }).lean(),
      ])
    : [[], []];

  const closesAtByShow = new Map(shows.map((s) => [s.showId, validUntil(s)]));
  const usedAt = new Map(admissions.map((a) => [`${a.bookingId}:${a.idx}`, a.usedAt]));
  const now = new Date();

  const result = list.map((b) => {
    if (!b || b.status !== "paid") return { ...b, tickets: [] };
    const closesAt = closesAtByShow.get(b.showId) || null;
    const tickets = seatLabels(b).map((label, idx) => {
      const used = usedAt.get(`${b._id}:${idx}`);
      return {
        idx,
        label,
        code: ticketCode(b._id, idx),
        ticketNo: ticketNo(b._id, idx),
        usedAt: used || null,
        state: used ? "used" : closesAt && now > closesAt ? "expired" : "valid",
      };
    });
    return { ...b, tickets, validUntil: closesAt };
  });

  return single ? result[0] : result;
}