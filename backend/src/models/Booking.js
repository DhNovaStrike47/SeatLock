import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    showId: { type: String, required: true },
    seats: [{ type: String }], // seat labels
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "processing", "paid", "failed", "expired", "cancelled"],
      default: "pending",
    },
    expiresAt: { type: Date, required: true }, // when the hold ends
    paymentRef: { type: String, default: null },
    failureReason: { type: String, default: null },
    idempotencyKey: { type: String },
  },
  { timestamps: true }
);

// Same user + same key = same booking (safe retries on bad networks)
bookingSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
bookingSchema.index({ status: 1, expiresAt: 1 });

export default mongoose.model("Booking", bookingSchema);