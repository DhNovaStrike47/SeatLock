import { Router } from "express";
import { listFavorites, addFavorite, removeFavorite } from "../controllers/favorite.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth); // saving concerts needs an account

router.get("/", listFavorites);
router.put("/:showId", addFavorite);
router.delete("/:showId", removeFavorite);

export default router;