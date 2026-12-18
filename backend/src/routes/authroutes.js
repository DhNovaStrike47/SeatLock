import { Router } from "express";
import {
  registerStart,
  registerVerify,
  login,
  loginVerify,
  forgotStart,
  forgotVerify,
  me,
} from "../controllers/authcontroller.js";
import { requireAuth } from "../middleware/auth.js";
import { authLimiter, otpSendLimiter } from "../middleware/rateLimit.js";

const router = Router();
router.post("/register/start", authLimiter, otpSendLimiter, registerStart); // emails the sign-up code
router.post("/register/verify", authLimiter, registerVerify); // checks it, creates the account
router.post("/login", authLimiter, login); // password; then the emailed code when LOGIN_OTP is on
router.post("/login/verify", authLimiter, loginVerify); // checks the login code
router.post("/forgot/start", otpSendLimiter, forgotStart); // emails the reset code
router.post("/forgot/verify", authLimiter, forgotVerify); // checks it and sets the new password
router.get("/me", requireAuth, me);

export default router;