import { Router } from "express";
import {
  createHold,
  getOffer,
  myBookings,
  payBooking,
  cancelBooking,
  getBooking,
  createPaymentOrder,
  verifyPayment,
  sendPaymentCode,
  verifyPaymentCode,
} from "../controllers/bookingcontroller.js";
import { requireAuth } from "../middleware/auth.js";
import { holdLimiter, payOtpLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.use(requireAuth); // every booking route needs a logged-in user

router.post("/hold", holdLimiter, createHold);
router.get("/offer", getOffer); // must stay above "/:id"
router.get("/mine", myBookings); // must stay above "/:id"
router.post("/:id/otp", payOtpLimiter, sendPaymentCode); // emails the payment code
router.post("/:id/otp/verify", verifyPaymentCode); // checks it; paying needs this first
router.post("/:id/order", createPaymentOrder);
router.post("/:id/verify", verifyPayment);
router.post("/:id/pay", payBooking);
router.post("/:id/cancel", cancelBooking);
router.get("/:id", getBooking);

export default router;