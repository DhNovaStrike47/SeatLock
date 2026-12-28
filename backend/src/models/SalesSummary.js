import mongoose from "mongoose";

// What is kept after an old concert is deleted: totals and the payment trail
const salesSummarySchema = new mongoose.Schema(
  {
    showId: { type: String, required: true, unique: true },
    title: String,
    artist: String,
    city: String,
    startsAt: Date,
    ticketsSold: Number,
    revenue: Number,
    refundedAmount: Number,
    payments: [
      {
        _id: false,
        bookingId: String,
        userId: String,
        status: String,
        amount: Number,
        seats: [String],
        paymentRef: String,
        razorpayOrderId: String,
        razorpayPaymentId: String,
        paidAt: Date,
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("SalesSummary", salesSummarySchema);