import jwt from "jsonwebtoken";
import { HttpError } from "./errorHandler.js";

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