import Booking from "../models/Booking.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { holdSeats, releaseBooking, confirmBooking } from "../services/holdservice.js";

// POST /api/bookings/hold   body: { showId, seats: ["A1-1-1", "A1-1-2"] }
// optional header: Idempotency-Key
export const createHold = asyncHandler(async (req, res) => {
  const { showId, seats } = req.body;
  if (typeof showId !== "string" || !Array.isArray(seats) || !seats.every((s) => typeof s === "string")) {
    throw new HttpError(400, "showId (string) and seats (array of strings) are required");
  }

  const { booking, replayed } = await holdSeats({
    showId,
    userId: req.user.id,
    labels: seats,
    idempotencyKey: req.get("Idempotency-Key") || undefined,
  });
  res.status(replayed ? 200 : 201).json({ booking, replayed });
});

// POST /api/bookings/:id/pay   body: { forceFail? }  (forceFail is a demo hook, off in production)
export const payBooking = asyncHandler(async (req, res) => {
  const { booking, replayed } = await confirmBooking({
    bookingId: req.params.id,
    userId: req.user.id,
    forceFail: process.env.NODE_ENV !== "production" && Boolean(req.body?.forceFail),
  });
  res.json({ booking, replayed });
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
  res.json({ booking });
});