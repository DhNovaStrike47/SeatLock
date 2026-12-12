import { Router } from "express";
import { getSeats, getSummary } from "../controllers/seatcontroller.js";

const router = Router();
router.get("/summary", getSummary);
router.get("/", getSeats);

export default router;