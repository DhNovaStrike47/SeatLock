import Seat, { RELEASE } from "../models/Seat.js";
import Booking from "../models/Booking.js";
import { broadcastSeats } from "../sockets/index.js";

export async function expireHolds() {
  const now = new Date();

  const expired = await Seat.find({ status: "held", holdExpiresAt: { $lte: now } })
    .select("_id showId label")
    .lean();

  if (expired.length) {
    const ids = expired.map((s) => s._id);
    await Seat.updateMany(
      { _id: { $in: ids }, status: "held", holdExpiresAt: { $lte: now } },
      { $set: RELEASE }
    );

    // Only announce seats that are really available now
    // (someone may have re-held one in between).
    const released = await Seat.find({ _id: { $in: ids }, status: "available" })
      .select("showId label")
      .lean();

    const byShow = {};
    for (const s of released) (byShow[s.showId] ||= []).push(s.label);
    for (const [showId, labels] of Object.entries(byShow)) {
      broadcastSeats(showId, labels, "available");
    }
  }

  await Booking.updateMany(
    { status: "pending", expiresAt: { $lte: now } },
    { $set: { status: "expired" } }
  );
}

export function startExpirySweeper(intervalMs = 10_000) {
  const timer = setInterval(() => {
    expireHolds().catch((err) => console.error("Expiry sweeper error:", err));
  }, intervalMs);
  return timer;
}