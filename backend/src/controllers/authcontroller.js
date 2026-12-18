import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Otp from "../models/Otp.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { signToken } from "../middleware/auth.js";
import { sendOtp, checkOtp } from "../services/otp.service.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const publicUser = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role || "user",
});

// Logging in also asks for an emailed code. Set LOGIN_OTP=false in .env to switch that off.
const loginOtpEnabled = () => String(process.env.LOGIN_OTP ?? "true").toLowerCase() !== "false";

const cleanEmail = (value) => {
  if (typeof value !== "string" || !EMAIL_RE.test(value)) throw new HttpError(400, "Enter a valid email");
  return value.toLowerCase().trim();
};
const checkPassword = (value) => {
  if (typeof value !== "string" || value.length < 6) throw new HttpError(400, "Password must be at least 6 characters");
  return value;
};
const session = (user) => ({ token: signToken(user), user: publicUser(user) });

// ---------- sign-up (2 steps, so nobody can register an email they do not own) ----------
//   1) POST /api/auth/register/start   { name, email, password }  -> emails a 6-digit code
//   2) POST /api/auth/register/verify  { email, otp }              -> creates the account and logs in

export const registerStart = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};

  if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "Name is required");
  const normalized = cleanEmail(email);
  checkPassword(password);

  if (await User.exists({ email: normalized })) throw new HttpError(409, "This email is already registered");

  const passwordHash = await bcrypt.hash(password, 10);
  const sent = await sendOtp({
    purpose: "register",
    key: normalized,
    email: normalized,
    name: name.trim(),
    passwordHash,
    subject: "Your SeatLock verification code",
    intro: "Use this code to finish creating your SeatLock account.",
  });

  res.json({ ok: true, email: normalized, ...sent });
});

export const registerVerify = asyncHandler(async (req, res) => {
  const normalized = cleanEmail(req.body?.email);
  const doc = await checkOtp({ purpose: "register", key: normalized, code: req.body?.otp });

  let user;
  try {
    user = await User.create({ name: doc.name, email: normalized, passwordHash: doc.passwordHash }); // everyone starts as a normal user
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "This email is already registered");
    throw err;
  }
  await Otp.deleteOne({ _id: doc._id });

  res.status(201).json(session(user));
});

// ---------- login ----------
//   1) POST /api/auth/login         { email, password }  -> token, or { otpRequired: true } when LOGIN_OTP is on
//   2) POST /api/auth/login/verify  { email, otp }       -> token

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") {
    throw new HttpError(400, "Email and password are required");
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, "Wrong email or password");

  if (!loginOtpEnabled()) return res.json(session(user));

  // The password was right: now the emailed code (the code is only ever sent after a right password)
  const sent = await sendOtp({
    purpose: "login",
    key: user.email,
    userId: String(user._id),
    email: user.email,
    subject: "Your SeatLock login code",
    intro: "Use this code to finish logging in to SeatLock.",
  });
  res.json({ otpRequired: true, email: user.email, ...sent });
});

export const loginVerify = asyncHandler(async (req, res) => {
  const normalized = cleanEmail(req.body?.email);
  const doc = await checkOtp({ purpose: "login", key: normalized, code: req.body?.otp });

  const user = await User.findById(doc.userId);
  if (!user) throw new HttpError(401, "Please log in again");
  await Otp.deleteOne({ _id: doc._id });

  res.json(session(user));
});

// ---------- forgot password ----------
//   1) POST /api/auth/forgot/start   { email }                        -> emails a code (the answer is the same for unknown emails)
//   2) POST /api/auth/forgot/verify  { email, otp, password }         -> sets the new password and logs in

export const forgotStart = asyncHandler(async (req, res) => {
  const normalized = cleanEmail(req.body?.email);
  const user = await User.findOne({ email: normalized });

  // Same answer whether or not the account exists, so this cannot be used to find out who is registered
  const answer = {
    ok: true,
    email: normalized,
    delivered: true,
    expiresInSeconds: (Number(process.env.OTP_MINUTES) || 10) * 60,
    resendInSeconds: Number(process.env.OTP_RESEND_SECONDS) || 30,
  };
  if (!user) return res.json(answer);

  try {
    const sent = await sendOtp({
      purpose: "reset",
      key: normalized,
      userId: String(user._id),
      email: normalized,
      subject: "Your SeatLock password reset code",
      intro: "Use this code to choose a new SeatLock password. If you did not ask for it, ignore this email: your password stays the same.",
    });
    return res.json({ ...answer, ...sent });
  } catch (err) {
    if (err.status === 429) return res.json({ ...answer, resendInSeconds: err.details?.retryAfter ?? answer.resendInSeconds });
    throw err;
  }
});

export const forgotVerify = asyncHandler(async (req, res) => {
  const normalized = cleanEmail(req.body?.email);
  const password = checkPassword(req.body?.password); // checked first, so a too-short password does not use up a try

  const doc = await checkOtp({ purpose: "reset", key: normalized, code: req.body?.otp });
  const user = await User.findById(doc.userId);
  if (!user) throw new HttpError(400, "This account no longer exists");

  await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(password, 10) } });
  await Otp.deleteOne({ _id: doc._id });

  res.json(session(user)); // the emailed code proved the email, so the person is logged in right away
});

// Current user from the database (so the role is always fresh)
export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(401, "Please log in again");
  res.json({ user: publicUser(user) });
});