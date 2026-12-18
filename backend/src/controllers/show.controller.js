import Show from "../models/Show.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { createShow, updateShow, updateLayout, showView, statsFor } from "../services/show.service.js";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const withStats = async (shows) => {
  const stats = await statsFor(shows.map((s) => s.showId));
  return shows.map((s) => ({ ...showView(s), stats: stats[s.showId] }));
};

// Look at the first bytes of the file, so a renamed .exe cannot pass as a picture
function imageTypeOf(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

// ---------- public ----------

// GET /api/shows : upcoming concerts
export const listShows = asyncHandler(async (req, res) => {
  const shows = await Show.find({
    status: { $in: ["published", "cancelled"] },
    startsAt: { $gt: new Date() },
  })
    .sort({ startsAt: 1 })
    .lean();
  res.json({ shows: await withStats(shows) });
});

// GET /api/shows/:showId
export const getShow = asyncHandler(async (req, res) => {
  const show = await Show.findOne({ showId: req.params.showId }).lean();
  if (!show || show.status === "draft") throw new HttpError(404, "Concert not found");
  res.json({ show: showView(show) });
});

// GET /api/shows/:showId/image : the concert picture (the address contains ?v=<version>)
export const getShowImage = asyncHandler(async (req, res) => {
  const show = await Show.findOne({ showId: req.params.showId }).select("+imageData +imageType");
  if (!show?.imageData) throw new HttpError(404, "This concert has no image");

  res.set({
    "Content-Type": show.imageType || "image/jpeg",
    "Cache-Control": "public, max-age=31536000, immutable", // safe: a new upload changes ?v=
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "cross-origin",
  });
  res.send(Buffer.from(show.imageData));
});

// ---------- admin ----------

// GET /api/admin/shows : every concert, any status
export const adminListShows = asyncHandler(async (req, res) => {
  const shows = await Show.find().sort({ startsAt: -1 }).lean();
  res.json({ shows: await withStats(shows) });
});

// POST /api/admin/shows : creates the concert AND all its seats
export const adminCreateShow = asyncHandler(async (req, res) => {
  const show = await createShow({ body: req.body, userId: req.user.id });
  res.status(201).json({ show: showView(show) });
});

// PATCH /api/admin/shows/:showId : dates, venue, deadline, limits (not the seat layout)
export const adminUpdateShow = asyncHandler(async (req, res) => {
  const show = await updateShow(req.params.showId, req.body);
  res.json({ show: showView(show) });
});

// PUT /api/admin/shows/:showId/layout : change seat capacity (add, reprice, remove free seats)
export const adminUpdateLayout = asyncHandler(async (req, res) => {
  const { show, added, removed, leftover } = await updateLayout(req.params.showId, req.body?.layout);
  res.json({ show: showView(show), added, removed, leftover });
});

// PATCH /api/admin/shows/:showId/status : publish / unpublish / cancel
export const adminSetStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!["draft", "published", "cancelled"].includes(status)) throw new HttpError(400, "Invalid status");
  const show = await Show.findOneAndUpdate({ showId: req.params.showId }, { $set: { status } }, { new: true });
  if (!show) throw new HttpError(404, "Concert not found");
  res.json({ show: showView(show) });
});

// PUT /api/admin/shows/:showId/image : the body is the raw image file
export const adminSetImage = asyncHandler(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new HttpError(400, "Send the picture as a JPEG, PNG or WebP file");
  }
  if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(413, "The image is too large (maximum 3 MB)");
  const type = imageTypeOf(buf);
  if (!type) throw new HttpError(400, "That file is not a valid JPEG, PNG or WebP image");

  const show = await Show.findOneAndUpdate(
    { showId: req.params.showId },
    { $set: { imageData: buf, imageType: type, imageVersion: Date.now() } },
    { new: true }
  );
  if (!show) throw new HttpError(404, "Concert not found");
  res.json({ show: showView(show) });
});

// DELETE /api/admin/shows/:showId/image
export const adminDeleteImage = asyncHandler(async (req, res) => {
  const show = await Show.findOneAndUpdate(
    { showId: req.params.showId },
    { $unset: { imageData: 1, imageType: 1 }, $set: { imageVersion: 0 } },
    { new: true }
  );
  if (!show) throw new HttpError(404, "Concert not found");
  res.json({ show: showView(show) });
});