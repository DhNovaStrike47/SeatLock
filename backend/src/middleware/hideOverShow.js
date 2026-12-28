import Show from "../models/Show.js";
import { asyncHandler, HttpError } from "./errorHandler.js";
import { isOver } from "../utils/showExpiry.js";

// Blocks the concert page and seat map of a finished (or deleted) concert, on every request
export const hideOverShow = asyncHandler(async (req, res, next) => {
  const showId = req.params.showId || req.query.showId;
  if (typeof showId !== "string" || !showId) return next(); // the controller reports the missing id

  const show = await Show.findOne({ showId }).select("startsAt").lean();
  if (!show || isOver(show)) throw new HttpError(404, "Concert not found");
  next();
});