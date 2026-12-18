import { rateLimit } from "express-rate-limit";

const base = { standardHeaders: "draft-7", legacyHeaders: false };

// Every API call: per IP
export const apiLimiter = rateLimit({
  ...base,
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_MAX) || 1000,
  message: { error: "Too many requests. Please slow down." },
});

// Login/register: only failed attempts count (brute-force protection)
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60_000,
  limit: 20,
  skipSuccessfulRequests: true,
  message: { error: "Too many attempts. Try again in a few minutes." },
});

// Seat holds: per USER, so a bot cannot hoard seats. Runs after requireAuth.
export const holdLimiter = rateLimit({
  ...base,
  windowMs: 60_000,
  limit: Number(process.env.HOLD_LIMIT_PER_MIN) || 15,
  keyGenerator: (req) => req.user.id,
  message: { error: "You are trying too fast. Please wait a minute." },
});

// Asking for a sign-up code: per IP, so nobody can flood inboxes
export const otpSendLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60_000,
  limit: 10,
  message: { error: "Too many codes requested. Try again in a few minutes." },
});

// Asking for a payment code: per USER. Runs after requireAuth.
export const payOtpLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60_000,
  limit: 10,
  keyGenerator: (req) => req.user.id,
  message: { error: "Too many codes requested. Try again in a few minutes." },
});