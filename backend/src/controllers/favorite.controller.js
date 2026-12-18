import User from "../models/User.js";
import Show from "../models/Show.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

const idsOf = async (userId) => (await User.findById(userId).select("favorites").lean())?.favorites || [];

// GET /api/favorites
export const listFavorites = asyncHandler(async (req, res) => {
  res.json({ ids: await idsOf(req.user.id) });
});

// PUT /api/favorites/:showId
export const addFavorite = asyncHandler(async (req, res) => {
  const exists = await Show.exists({ showId: req.params.showId, status: { $ne: "draft" } });
  if (!exists) throw new HttpError(404, "Concert not found");
  await User.updateOne({ _id: req.user.id }, { $addToSet: { favorites: req.params.showId } });
  res.json({ ids: await idsOf(req.user.id) });
});

// DELETE /api/favorites/:showId
export const removeFavorite = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $pull: { favorites: req.params.showId } });
  res.json({ ids: await idsOf(req.user.id) });
});