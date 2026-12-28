import Booking from "../models/Booking.js";
import User from "../models/User.js";

// FIRST_BOOKING_DISCOUNT_PERCENT=10  (0 switches the offer off)
// FIRST_BOOKING_DISCOUNT_MAX=0       (largest discount in rupees, 0 = no limit)
export function offerSettings() {
  const raw = process.env.FIRST_BOOKING_DISCOUNT_PERCENT;
  const percent = raw === undefined || raw === "" ? 10 : Number(raw);
  const max = Number(process.env.FIRST_BOOKING_DISCOUNT_MAX) || 0;
  return {
    percent: Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 90) : 10,
    maxDiscount: Math.max(max, 0),
  };
}

// Whole rupees, never more than the cap, and a booking is never free
export function discountFor(subtotal, { percent, maxDiscount }) {
  if (!percent || subtotal <= 1) return 0;
  let discount = Math.round((subtotal * percent) / 100);
  if (maxDiscount > 0) discount = Math.min(discount, maxDiscount);
  return Math.min(discount, subtotal - 1);
}

// Has this user never completed a paid booking, and is the offer not used by a live booking?
export async function isFirstBookingEligible(userId) {
  if (!offerSettings().percent) return false;

  // The offer goes back to the user when the booking that held it never got paid
  await Booking.updateMany(
    { userId, firstOffer: true, status: { $in: ["cancelled", "expired", "failed", "refunded"] } },
    { $unset: { firstOffer: 1 } }
  );

  const [before, paid, holding] = await Promise.all([
    User.exists({ _id: userId, hasBooked: true }),
    Booking.exists({ userId, status: "paid" }),
    Booking.exists({ userId, firstOffer: true }),
  ]);
  return !before && !paid && !holding;
}