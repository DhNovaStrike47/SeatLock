import { Router } from "express";
import { listShows, getShow, getShowImage } from "../controllers/show.controller.js";

const router = Router();
router.get("/", listShows);
router.get("/:showId/image", getShowImage);
router.get("/:showId", getShow);

export default router;