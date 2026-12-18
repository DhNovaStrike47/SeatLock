import jwt from "jsonwebtoken";
import { HttpError } from "./errorHandler.js";
import User from "../models/User.js";

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

// Stateless: the signed token is trusted, so no database lookup per request.
export function requireAuth(req, res, next) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return next(new HttpError(401, "Please log in"));
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, name: payload.name };
    next();
  } catch {
    next(new HttpError(401, "Session expired. Please log in again"));
  }
}

// Role is read from the database, so removing someone's admin role works immediately.
export async function requireAdmin(req, res, next) {
  try {
    const user = await User.findById(req.user.id).select("role");
    if (user?.role !== "admin") return next(new HttpError(403, "Admins only"));
    next();
  } catch (err) {
    next(err);
  }
}