import mongoose from "mongoose";

// A snapshot of every seat in the booking (price and attendee as bought)
const itemSchema = new mongoose.Schema(
  {
    label: String,
    section: String,
    row: Number,
    number: Number,
    price: Number,
    attendee: String,
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    showId: { type: String, required: true },
    seats: [{ type: String }], // seat labels
    items: { type: [itemSchema], default: [] },

    subtotal: { type: Number, default: null }, // price of all seats before any discount
    discount: { type: Number, default: 0 }, // rupees taken off
    discountPercent: { type: Number, default: 0 },
    firstOffer: { type: Boolean }, // true only on the booking that holds the first-booking offer
    amount: { type: Number, required: true }, // what the customer pays (after the discount)

    status: {
      type: String,
      enum: ["pending", "processing", "paid", "failed", "expired", "cancelled", "refunded"],
      default: "pending",
    },
    expiresAt: { type: Date, required: true }, // when the hold ends (never later than the booking deadline)
    paidAt: { type: Date, default: null },
    paymentRef: { type: String, default: null },
    failureReason: { type: String, default: null },
    idempotencyKey: { type: String },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
  },
  { timestamps: true }
);

bookingSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

// Only ONE booking per user can ever hold the first-booking offer (this is what makes it race-proof)
bookingSchema.index(
  { userId: 1, firstOffer: 1 },
  { unique: true, partialFilterExpression: { firstOffer: true } }
);

bookingSchema.index({ status: 1, expiresAt: 1 });
bookingSchema.index({ razorpayOrderId: 1 });
bookingSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Booking", bookingSchema);