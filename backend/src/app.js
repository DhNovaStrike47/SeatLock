import express from "express";
import cors from "cors";
import authRoutes from "./routes/authroutes.js";
import seatRoutes from "./routes/seatroutes.js";
import bookingRoutes from "./routes/bookingroutes.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "10kb" }));
app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/seats", seatRoutes); // public: anyone can look at the seat map
app.use("/api/bookings", bookingRoutes); // protected

app.use(notFound);
app.use(errorHandler);

export default app;