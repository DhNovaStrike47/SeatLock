import mongoose from "mongoose";
import Seat, { RELEASE } from "../models/Seat.js";
import Booking from "../models/Booking.js";
import { HttpError } from "../middleware/errorHandler.js";
import { chargePayment } from "./paymentservice.js";
import { broadcastSeats } from "../sockets/index.js";

const MAX_SEATS_PER_BOOKING = 6;
const PAYMENT_GRACE_MS = 2 * 60 * 1000; // keep seats safe while payment runs

const holdMs = () => (Number(process.env.HOLD_MINUTES) || 5) * 60 * 1000;

/**
 * HOLD seats for a user (all-or-nothing).
 * Each seat is claimed with ONE atomic conditional update:
 * "take it only if it is available, or its old hold has expired".
 * Two people can never both pass that condition for the same seat.
 */
export async function holdSeats({ showId, userId, labels, idempotencyKey }) {
  if (!showId || !userId) throw new HttpError(400, "showId and userId are required");
  if (!Array.isArray(labels) || labels.length === 0) {
    throw new HttpError(400, "seats must be a non-empty array of seat labels");
  }
  labels = [...new Set(labels)];
  if (labels.length > MAX_SEATS_PER_BOOKING) {
    throw new HttpError(400, `You can hold at most ${MAX_SEATS_PER_BOOKING} seats at once`);
  }

  // Retried request with the same key -> return the original result
  if (idempotencyKey) {
    const existing = await Booking.findOne({ userId, idempotencyKey });
    if (existing) return { booking: existing, replayed: true };
  }

  const found = await Seat.find({ showId, label: { $in: labels } })
    .select("label price")
    .lean();
  if (found.length !== labels.length) {
    throw new HttpError(404, "One or more seats do not exist");
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + holdMs());
  const holdId = new mongoose.Types.ObjectId(); // also becomes the booking _id

  const claim = await Seat.updateMany(
    {
      showId,
      label: { $in: labels },
      $or: [
        { status: "available" },
        { status: "held", holdExpiresAt: { $lte: now } }, // lazy expiry
      ],
    },
    { $set: { status: "held", holdId, heldBy: userId, holdExpiresAt: expiresAt } }
  );

  if (claim.modifiedCount !== labels.length) {
    // We only got some seats. Give back exactly the ones we took (matched by holdId).
    await Seat.updateMany({ holdId }, { $set: RELEASE });
    const unavailable = await Seat.find({
      showId,
      label: { $in: labels },
      $or: [
        { status: "sold" },
        { status: "held", holdExpiresAt: { $gt: new Date() } },
      ],
    })
      .select("label -_id")
      .lean();
    throw new HttpError(409, "Some seats are no longer available", {
      unavailable: unavailable.map((s) => s.label),
    });
  }

  let booking;
  try {
    booking = await Booking.create({
      _id: holdId,
      userId,
      showId,
      seats: labels,
      amount: found.reduce((sum, s) => sum + s.price, 0),
      expiresAt,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
  } catch (err) {
    await Seat.updateMany({ holdId }, { $set: RELEASE });
    throw err;
  }

  broadcastSeats(showId, labels, "held");
  return { booking, replayed: false };
}

/** Cancel a pending hold early and put the seats back on sale. */
export async function releaseBooking({ bookingId, userId }) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, userId, status: "pending" },
    { $set: { status: "cancelled" } },
    { new: true }
  );
  if (!booking) throw new HttpError(409, "Booking not found or can no longer be cancelled");

  await Seat.updateMany({ holdId: booking._id, status: "held" }, { $set: RELEASE });
  broadcastSeats(booking.showId, booking.seats, "available");
  return booking;
}

/**
 * PAY for a booking.
 * Order matters so nobody pays for a seat they do not get:
 *   1. atomically move pending -> processing (only if the hold is still valid)
 *   2. extend the seat hold a little so the sweeper cannot release it mid-payment
 *   3. charge
 *   4. success -> seats sold + booking paid | failure -> seats released
 * Sending the same pay request twice is safe: only one request wins step 1.
 */
export async function confirmBooking({ bookingId, userId, forceFail = false }) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, userId, status: "pending", expiresAt: { $gt: new Date() } },
    { $set: { status: "processing" } },
    { new: true }
  );

  if (!booking) {
    const current = await Booking.findOne({ _id: bookingId, userId });
    if (!current) throw new HttpError(404, "Booking not found");
    if (current.status === "paid") return { booking: current, replayed: true };
    if (current.status === "processing") {
      throw new HttpError(409, "Payment is already in progress");
    }
    if (current.status === "pending" || current.status === "expired") {
      throw new HttpError(410, "Your hold has expired. Please select seats again.");
    }
    throw new HttpError(409, `Booking is ${current.status}`);
  }

  // Make sure we still own every seat, and protect them during payment
  const protect = await Seat.updateMany(
    { holdId: booking._id, status: "held", holdExpiresAt: { $gt: new Date() } },
    { $max: { holdExpiresAt: new Date(Date.now() + PAYMENT_GRACE_MS) } }
  );
  if (protect.matchedCount !== booking.seats.length) {
    await Booking.updateOne(
      { _id: booking._id },
      { $set: { status: "failed", failureReason: "Hold lost before payment" } }
    );
    await Seat.updateMany({ holdId: booking._id, status: "held" }, { $set: RELEASE });
    broadcastSeats(booking.showId, booking.seats, "available");
    throw new HttpError(409, "Your seats are no longer held. You were not charged.");
  }

  let payment;
  try {
    payment = await chargePayment({
      amount: booking.amount,
      userId,
      bookingId: booking._id,
      forceFail,
    });
  } catch (err) {
    await Booking.updateOne(
      { _id: booking._id },
      { $set: { status: "failed", failureReason: err.message } }
    );
    await Seat.updateMany({ holdId: booking._id, status: "held" }, { $set: RELEASE });
    broadcastSeats(booking.showId, booking.seats, "available");
    throw new HttpError(402, "Payment failed. Your seats were released.");
  }

  await Seat.updateMany(
    { holdId: booking._id, status: "held" },
    { $set: { status: "sold", soldTo: userId, holdExpiresAt: null } }
  );
  const paid = await Booking.findByIdAndUpdate(
    booking._id,
    { $set: { status: "paid", paymentRef: payment.reference } },
    { new: true }
  );

  broadcastSeats(booking.showId, booking.seats, "sold");
  return { booking: paid, replayed: false };
}