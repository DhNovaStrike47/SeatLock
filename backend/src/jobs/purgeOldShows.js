import Show from "../models/Show.js";
import Seat from "../models/Seat.js";
import Booking from "../models/Booking.js";
import Admission from "../models/Admission.js";
import User from "../models/User.js";
import SalesSummary from "../models/SalesSummary.js";
import { validUntil } from "../services/ticket.service.js";

const DAY = 24 * 3600 * 1000;
const BATCH = 5000;

function keepDays() {
  const n = Number(process.env.CLEANUP_DAYS || 5);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

async function deleteInBatches(Model, filter) {
  for (;;) {
    const docs = await Model.find(filter).select("_id").limit(BATCH).lean();
    if (!docs.length) return;
    await Model.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
  }
}

// Money that is still open: such a concert must not be deleted
async function hasOpenMoney(show) {
  const open = [
    { status: "processing" },
    { status: "pending", razorpayOrderId: { $ne: null } },
    { status: "failed", failureReason: /REFUND NEEDED/ },
  ];
  // a cancelled concert still owes every paid booking until it is marked refunded
  if (show.status === "cancelled") open.push({ status: "paid" });
  return Boolean(await Booking.exists({ showId: show.showId, $or: open }));
}

// Written once, before anything is deleted, so a rerun never replaces it with partial data
async function saveSummary(show) {
  const bookings = await Booking.find({ showId: show.showId, status: { $in: ["paid", "refunded"] } }).lean();
  const paid = bookings.filter((b) => b.status === "paid");
  const total = (list) => list.reduce((sum, b) => sum + b.amount, 0);

  await SalesSummary.updateOne(
    { showId: show.showId },
    {
      $setOnInsert: {
        title: show.title,
        artist: show.artist,
        city: show.city,
        startsAt: show.startsAt,
        ticketsSold: paid.reduce((n, b) => n + b.seats.length, 0),
        revenue: total(paid),
        refundedAmount: total(bookings.filter((b) => b.status === "refunded")),
        payments: bookings.map((b) => ({ ...b, bookingId: String(b._id) })),
      },
    },
    { upsert: true }
  );

  // remember earlier buyers, so the first-booking discount is not given again
  await User.updateMany({ _id: { $in: paid.map((b) => b.userId) } }, { $set: { hasBooked: true } });
}

async function deleteShow(showId) {
  await deleteInBatches(Seat, { showId });
  await deleteInBatches(Admission, { showId });
  await deleteInBatches(Booking, { showId });
  await User.updateMany({ favorites: showId }, { $pull: { favorites: showId } });
  await Show.deleteOne({ showId }); // last, so a half-finished run is picked up again
}

export async function purgeOldShows(now = new Date()) {
  const cutoff = new Date(now.getTime() - keepDays() * DAY);
  const dryRun = process.env.CLEANUP_DRY_RUN !== "false"; // deletes only when set to false

  const started = await Show.find({ startsAt: { $lt: cutoff } }).lean();
  for (const show of started.filter((s) => validUntil(s) < cutoff)) {
    if (await hasOpenMoney(show)) {
      console.log(`Cleanup: kept "${show.title}" (${show.showId}), money is still open`);
    } else if (dryRun) {
      console.log(`Cleanup (dry run): would delete "${show.title}" (${show.showId})`);
    } else {
      await saveSummary(show);
      await deleteShow(show.showId);
      console.log(`Cleanup: deleted "${show.title}" (${show.showId})`);
    }
  }
}

// Runs at server start (catches up after the server slept), then every hour
export function startShowCleanup(intervalMs = 3600 * 1000) {
  if (process.env.CLEANUP_ENABLED === "false") return null;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await purgeOldShows();
    } catch (err) {
      console.error("Cleanup error:", err);
    } finally {
      busy = false;
    }
  };
  run();
  return setInterval(run, intervalMs);
}