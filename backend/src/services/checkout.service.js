import Booking from "../models/Booking.js";
import Seat, { RELEASE } from "../models/Seat.js";
import { HttpError } from "../middleware/errorHandler.js";
import { broadcastSeats } from "../sockets/index.js";
import * as razorpay from "./razorpay.service.js";
import { getOpenShow } from "./show.service.js";

const checkoutMs = () => (Number(process.env.CHECKOUT_MINUTES) || 5) * 60 * 1000;

const payload = (b) => ({
  provider: "razorpay",
  keyId: process.env.RAZORPAY_KEY_ID,
  orderId: b.razorpayOrderId,
  amount: Math.round(b.amount * 100),
  currency: "INR",
  booking: b,
});

// Tell browsers which of these seats are really free now
async function announceFreed(showId, labels) {
  const freed = await Seat.find({ showId, label: { $in: labels }, status: "available" })
    .select("label -_id")
    .lean();
  broadcastSeats(showId, freed.map((s) => s.label), "available");
}

/**
 * Step 1: create a Razorpay order and give the seats one fresh payment window.
 * Only one request can claim the right to create the order (the "creating" marker).
 */
export async function startCheckout({ bookingId, userId }) {
  const now = new Date();

  // The show must still be open, and the payment window never goes past the booking deadline
  const pre = await Booking.findOne({ _id: bookingId, userId }).select("showId");
  if (!pre) throw new HttpError(404, "Booking not found");
  const show = await getOpenShow(pre.showId);
  const until = new Date(Math.min(now.getTime() + checkoutMs(), show.bookingDeadline.getTime()));

  const claimed = await Booking.findOneAndUpdate(
    { _id: bookingId, userId, status: "pending", expiresAt: { $gt: now }, razorpayOrderId: null },
    { $set: { razorpayOrderId: "creating" }, $max: { expiresAt: until } },
    { new: true }
  );

  if (!claimed) {
    const b = await Booking.findOne({ _id: bookingId, userId });
    if (!b) throw new HttpError(404, "Booking not found");
    if (b.status === "paid") throw new HttpError(409, "This booking is already paid");
    if (b.status === "pending" && b.razorpayOrderId === "creating") {
      throw new HttpError(409, "Payment is being set up. Please try again in a moment.");
    }
    if (b.status === "pending" && b.razorpayOrderId && b.expiresAt > now) {
      return payload(b); // same order again: safe to retry
    }
    throw new HttpError(410, "Your hold has expired. Please select seats again.");
  }

  // Keep the seats safe for the whole payment window
  const protect = await Seat.updateMany(
    { holdId: claimed._id, status: "held", holdExpiresAt: { $gt: now } },
    { $max: { holdExpiresAt: until } }
  );
  if (protect.matchedCount !== claimed.seats.length) {
    await Booking.updateOne(
      { _id: claimed._id },
      { $set: { status: "failed", failureReason: "Hold lost before payment" } }
    );
    await Seat.updateMany({ holdId: claimed._id, status: "held" }, { $set: RELEASE });
    await announceFreed(claimed.showId, claimed.seats);
    throw new HttpError(409, "Your seats are no longer held. You were not charged.");
  }

  try {
    const order = await razorpay.createOrder({
      amountInr: claimed.amount,
      receipt: String(claimed._id),
      notes: { bookingId: String(claimed._id), userId: String(userId) },
    });
    const updated = await Booking.findByIdAndUpdate(
      claimed._id,
      { $set: { razorpayOrderId: order.id } },
      { new: true }
    );
    return payload(updated);
  } catch (err) {
    await Booking.updateOne({ _id: claimed._id, razorpayOrderId: "creating" }, { $set: { razorpayOrderId: null } });
    throw err;
  }
}

/**
 * Step 2 (money is confirmed): turn the held seats into sold seats.
 * Used by both the browser callback and the webhook, so it must be safe to run twice.
 * If the seats are no longer ours, the payment is refunded.
 */
export async function finalizePayment({ bookingId, orderId, paymentId }) {
  const booking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      razorpayOrderId: orderId,
      status: { $in: ["pending", "expired", "cancelled", "failed"] },
    },
    { $set: { status: "processing", razorpayPaymentId: paymentId } },
    { new: true }
  );

  if (!booking) {
    const current = await Booking.findById(bookingId);
    if (current?.status === "paid") return { booking: current, replayed: true };
    if (current?.status === "processing") {
      throw new HttpError(409, "Your payment is being confirmed. Please wait a moment.");
    }
    throw new HttpError(409, `Booking is ${current?.status ?? "missing"}`);
  }

  // Seats are ours as long as nobody else claimed them (holdId still matches)
  const sold = await Seat.updateMany(
    { holdId: booking._id, status: "held" },
    { $set: { status: "sold", soldTo: String(booking.userId), holdExpiresAt: null } }
  );

  if (sold.modifiedCount !== booking.seats.length) {
    // Some seats were lost: undo, then give the money back
    await Seat.updateMany({ holdId: booking._id, status: "sold" }, { $set: { ...RELEASE, soldTo: null } });

    let refunded = false;
    try {
      await razorpay.refundPayment(paymentId);
      refunded = true;
    } catch (err) {
      console.error("REFUND FAILED, handle manually:", paymentId, err.message);
    }
    await Booking.updateOne(
      { _id: booking._id },
      {
        $set: {
          status: refunded ? "refunded" : "failed",
          failureReason: refunded
            ? "Seats were no longer held. Payment refunded."
            : "Seats were no longer held. REFUND NEEDED.",
        },
      }
    );
    await announceFreed(booking.showId, booking.seats);
    throw new HttpError(
      409,
      refunded
        ? "Your seats were no longer held, so your payment was refunded."
        : "Your seats were no longer held. Please contact support for a refund."
    );
  }

  const paid = await Booking.findByIdAndUpdate(
    booking._id,
    { $set: { status: "paid", paymentRef: paymentId } },
    { new: true }
  );
  broadcastSeats(booking.showId, booking.seats, "sold");
  return { booking: paid, replayed: false };
}

/** The browser reports a finished payment: check the signature first. */
export async function verifyCheckout({ bookingId, userId, paymentId, signature }) {
  const booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking || !booking.razorpayOrderId || booking.razorpayOrderId === "creating") {
    throw new HttpError(404, "No payment in progress for this booking");
  }
  // Use OUR stored order id, never the one the browser sends
  const ok = razorpay.verifyCheckoutSignature({
    orderId: booking.razorpayOrderId,
    paymentId,
    signature,
  });
  if (!ok) throw new HttpError(400, "Payment could not be verified");

  return finalizePayment({ bookingId: booking._id, orderId: booking.razorpayOrderId, paymentId });
}