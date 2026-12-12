import Seat from "../models/Seat.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

// GET /api/seats?showId=show-1&section=A
export const getSeats = asyncHandler(async (req, res) => {
  const { showId, section } = req.query;
  if (!showId) throw new HttpError(400, "showId is required");

  const filter = { showId };
  if (section) filter.section = section;

  const seats = await Seat.find(filter)
    .select("label section row number price status holdExpiresAt -_id")
    .sort({ row: 1, number: 1 })
    .lean();

  const now = Date.now();
  const result = seats.map((s) => ({
    label: s.label,
    section: s.section,
    row: s.row,
    number: s.number,
    price: s.price,
    // an expired hold counts as available even before the sweeper runs
    status:
      s.status === "held" && s.holdExpiresAt && s.holdExpiresAt.getTime() <= now
        ? "available"
        : s.status,
  }));

  res.json({ showId, count: result.length, seats: result });
});

// GET /api/seats/summary?showId=show-1  -> counts per section
export const getSummary = asyncHandler(async (req, res) => {
  const { showId } = req.query;
  if (!showId) throw new HttpError(400, "showId is required");

  const now = new Date();
  const rows = await Seat.aggregate([
    { $match: { showId } },
    {
      $project: {
        section: 1,
        eff: {
          $cond: [
            { $and: [{ $eq: ["$status", "held"] }, { $lte: ["$holdExpiresAt", now] }] },
            "available",
            "$status",
          ],
        },
      },
    },
    { $group: { _id: { section: "$section", status: "$eff" }, count: { $sum: 1 } } },
    { $sort: { "_id.section": 1 } },
  ]);

  const summary = {};
  for (const { _id, count } of rows) {
    const s = (summary[_id.section] ??= { available: 0, held: 0, sold: 0, total: 0 });
    s[_id.status] = count;
    s.total += count;
  }
  res.json({ showId, sections: summary });
});