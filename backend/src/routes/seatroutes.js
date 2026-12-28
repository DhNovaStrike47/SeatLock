import { Router } from "express";
import { getSeats, getSummary } from "../controllers/seatcontroller.js";
import { hideOverShow } from "../middleware/hideOverShow.js";

const router = Router();
router.get("/summary", hideOverShow, getSummary);
router.get("/", hideOverShow, getSeats);

export default router;