import Booking from "../models/Booking.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { verifyWebhookSignature } from "../services/razorpay.service.js";
import { finalizePayment } from "../services/checkout.service.js";

// Razorpay calls this even if the user closed the tab right after paying
export const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.get("X-Razorpay-Signature");
  if (!verifyWebhookSignature(req.rawBody, signature)) {
    throw new HttpError(400, "Invalid webhook signature");
  }

  const { event, payload } = req.body;
  if (event === "payment.captured" || event === "order.paid") {
    const payment = payload?.payment?.entity;
    if (payment?.order_id && payment?.id) {
      const booking = await Booking.findOne({ razorpayOrderId: payment.order_id });
      if (booking) {
        try {
          await finalizePayment({
            bookingId: booking._id,
            orderId: payment.order_id,
            paymentId: payment.id,
          });
        } catch (err) {
          console.error("Webhook finalize:", err.message); // refunds/replays are expected here
        }
      }
    }
  }
  res.json({ ok: true }); // always answer 200 once the signature is valid
});