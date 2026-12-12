import { Router } from "express";
import {
  createHold,
  payBooking,
  cancelBooking,
  getBooking,
} from "../controllers/bookingcontroller.js";
import { requireAuth } from "../middleware/auth.js";
import { holdLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.use(requireAuth); // every booking route needs a logged-in user

router.post("/hold", holdLimiter, createHold);
router.post("/:id/pay", payBooking);
router.post("/:id/cancel", cancelBooking);
router.get("/:id", getBooking);

export default router;