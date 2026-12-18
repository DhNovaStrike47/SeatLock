import { Router } from "express";
import { bookingTickets, scan } from "../controllers/ticket.controller.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/booking/:bookingId", bookingTickets); // the owner's own tickets
router.post("/scan", requireAdmin, scan); // staff only

export default router;