import { Router } from "express";
import { razorpayWebhook } from "../controllers/payment.controller.js";

const router = Router();
router.post("/webhook", razorpayWebhook); // no login: secured by the signature

export default router;