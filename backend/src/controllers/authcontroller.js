import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { signToken } from "../middleware/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email });

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "Name is required");
  if (typeof email !== "string" || !EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email");
  if (typeof password !== "string" || password.length < 6) {
    throw new HttpError(400, "Password must be at least 6 characters");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "This email is already registered");
    throw err;
  }
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== "string" || typeof password !== "string") {
    throw new HttpError(400, "Email and password are required");
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, "Wrong email or password"); // same message for both cases

  res.json({ token: signToken(user), user: publicUser(user) });
});

export const me = (req, res) => res.json({ user: req.user });