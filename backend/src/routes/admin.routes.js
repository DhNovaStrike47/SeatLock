import express, { Router } from "express";
import {
  adminListShows,
  adminCreateShow,
  adminUpdateShow,
  adminUpdateLayout,
  adminSetStatus,
  adminSetImage,
  adminDeleteImage,
} from "../controllers/show.controller.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireAdmin); // everything here is admin only

// Pictures arrive as the raw file (not JSON), so the normal 10 KB JSON limit does not apply
const imageParser = express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "3mb" });

router.get("/shows", adminListShows);
router.post("/shows", adminCreateShow);
router.put("/shows/:showId/layout", adminUpdateLayout);
router.put("/shows/:showId/image", imageParser, adminSetImage);
router.delete("/shows/:showId/image", adminDeleteImage);
router.patch("/shows/:showId/status", adminSetStatus);
router.patch("/shows/:showId", adminUpdateShow);

export default router;