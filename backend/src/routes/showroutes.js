import { Router } from "express";
import { listShows, getShow, getShowImage } from "../controllers/show.controller.js";
import { hideOverShow } from "../middleware/hideOverShow.js";

const router = Router();
router.get("/", listShows);
router.get("/:showId/image", getShowImage);
router.get("/:showId", hideOverShow, getShow);

export default router;