import Booking from "../models/Booking.js";
import Show from "../models/Show.js";
import User from "../models/User.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { holdSeats, releaseBooking, confirmBooking } from "../services/holdservice.js";
import { paymentProvider } from "../config/payment.js";
import { startCheckout, verifyCheckout } from "../services/checkout.service.js";
import { showView } from "../services/show.service.js";
import { isFirstBookingEligible, offerSettings } from "../services/offer.service.js";
import { withTickets } from "../services/ticket.service.js";
import {
  sendOtp,
  checkOtp,
  maskEmail,
  markPaymentVerified,
  requirePaymentOtp,
  clearPaymentOtp,
  PAYMENT_PROOF_MINUTES,
} from "../services/otp.service.js";

// POST /api/bookings/hold   body: { showId, seats: [...], attendees: { "A1-1-1": "Name" } }
export const createHold = asyncHandler(async (req, res) => {
  const { showId, seats } = req.body || {}; // Express 5 leaves req.body undefined when nothing was sent
  if (typeof showId !== "string" || !Array.isArray(seats) || !seats.every((s) => typeof s === "string")) {
    throw new HttpError(400, "showId (string) and seats (array of strings) are required");
  }
  const raw = req.body?.attendees;
  const attendees = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  const { booking, replayed } = await holdSeats({
    showId,
    userId: req.user.id,
    labels: seats,
    attendees,
    idempotencyKey: req.get("Idempotency-Key") || undefined,
  });
  res.status(replayed ? 200 : 201).json({ booking, replayed });
});

// GET /api/bookings/offer : does the logged-in user still have the first-booking discount?
export const getOffer = asyncHandler(async (req, res) => {
  const { percent, maxDiscount } = offerSettings();
  res.json({ eligible: await isFirstBookingEligible(req.user.id), percent, maxDiscount });
});

// Bookings made before seat snapshots existed: rebuild the list from the seat labels
function legacyItems(b) {
  const each = b.seats.length ? Math.round(b.amount / b.seats.length) : 0;
  return b.seats.map((label) => {
    const [section, row, number] = label.split("-");
    return { label, section, row: Number(row), number: Number(number), price: each, attendee: "" };
  });
}

// GET /api/bookings/mine : paid tickets, refunds and active holds of the logged-in user
export const myBookings = asyncHandler(async (req, res) => {
  const now = new Date();
  const bookings = await Booking.find({
    userId: req.user.id,
    $or: [
      { status: { $in: ["paid", "refunded"] } },
      { status: "pending", expiresAt: { $gt: now } },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const showIds = [...new Set(bookings.map((b) => b.showId))];
  const shows = await Show.find({ showId: { $in: showIds } }).lean();
  const byId = new Map(shows.map((s) => [s.showId, showView(s)]));

  const withItems = bookings.map((b) => ({ ...b, items: b.items?.length ? b.items : legacyItems(b) }));
  const ticketed = await withTickets(withItems); // paid bookings get a QR code, used time and expiry per seat
  res.json({ bookings: ticketed.map((b) => ({ ...b, show: byId.get(b.showId) || null })) });
});

// POST /api/bookings/:id/pay   (demo gateway only; must be OFF when real payments are on)
export const payBooking = asyncHandler(async (req, res) => {
  if (paymentProvider() !== "mock") {
    throw new HttpError(400, "Use the checkout window to pay");
  }
  await requirePaymentOtp({ bookingId: req.params.id, userId: req.user.id }); // the emailed code was confirmed
  const { booking, replayed } = await confirmBooking({
    bookingId: req.params.id,
    userId: req.user.id,
    forceFail: process.env.NODE_ENV !== "production" && Boolean(req.body?.forceFail),
  });
  await clearPaymentOtp(booking._id); // used up
  res.json({ booking: await withTickets(booking), replayed });
});

// POST /api/bookings/:id/order
export const createPaymentOrder = asyncHandler(async (req, res) => {
  if (paymentProvider() !== "razorpay") {
    throw new HttpError(400, "Online payments are not enabled");
  }
  await requirePaymentOtp({ bookingId: req.params.id, userId: req.user.id }); // the emailed code was confirmed
  res.json(await startCheckout({ bookingId: req.params.id, userId: req.user.id }));
});

// POST /api/bookings/:id/verify
export const verifyPayment = asyncHandler(async (req, res) => {
  if (paymentProvider() !== "razorpay") {
    throw new HttpError(400, "Online payments are not enabled");
  }
  const { razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  if (typeof paymentId !== "string" || typeof signature !== "string") {
    throw new HttpError(400, "Payment details are missing");
  }
  const { booking, replayed } = await verifyCheckout({
    bookingId: req.params.id,
    userId: req.user.id,
    paymentId,
    signature,
  });
  await clearPaymentOtp(booking._id); // used up
  res.json({ booking: await withTickets(booking), replayed });
});

// A booking that can still be paid: yours, pending, and the hold has not run out
async function ownPendingBooking(id, userId) {
  const booking = await Booking.findOne({ _id: id, userId });
  if (!booking) throw new HttpError(404, "Booking not found");
  if (booking.status !== "pending" || booking.expiresAt <= new Date()) {
    throw new HttpError(410, "Your hold has expired. Please select seats again.");
  }
  return booking;
}

// POST /api/bookings/:id/otp : emails a 6-digit code that must be confirmed before paying
export const sendPaymentCode = asyncHandler(async (req, res) => {
  const booking = await ownPendingBooking(req.params.id, req.user.id);
  const user = await User.findById(req.user.id).select("email");
  if (!user) throw new HttpError(401, "Please log in again");

  const sent = await sendOtp({
    purpose: "payment",
    key: String(booking._id),
    userId: req.user.id,
    email: user.email,
    subject: "Your SeatLock payment code",
    intro: `Use this code to confirm your payment of Rs. ${Number(booking.amount).toLocaleString("en-IN")} for ${booking.seats.length} seat(s).`,
  });
  res.json({ ok: true, maskedEmail: maskEmail(user.email), ...sent });
});

// POST /api/bookings/:id/otp/verify   body: { otp }
export const verifyPaymentCode = asyncHandler(async (req, res) => {
  const booking = await ownPendingBooking(req.params.id, req.user.id);
  const doc = await checkOtp({ purpose: "payment", key: String(booking._id), code: req.body?.otp });
  await markPaymentVerified(doc);
  res.json({ ok: true, validForSeconds: PAYMENT_PROOF_MINUTES * 60 });
});

// POST /api/bookings/:id/cancel
export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await releaseBooking({ bookingId: req.params.id, userId: req.user.id });
  res.json({ booking });
});

// GET /api/bookings/:id
export const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, userId: req.user.id });
  if (!booking) throw new HttpError(404, "Booking not found");
  res.json({ booking: await withTickets(booking) });
});