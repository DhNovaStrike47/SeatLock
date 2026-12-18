import express from "express";
import cors from "cors";
import authRoutes from "./routes/authroutes.js";
import seatRoutes from "./routes/seatroutes.js";
import showRoutes from "./routes/showroutes.js";
import adminRoutes from "./routes/admin.routes.js";
import bookingRoutes from "./routes/bookingroutes.js";
import favoriteRoutes from "./routes/favorite.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import ticketRoutes from "./routes/ticket.routes.js";
import { paymentProvider } from "./config/payment.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(cors());

// keep the raw body: the webhook signature is computed over the exact bytes
app.use(
  express.json({
    limit: "10kb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/config", (req, res) =>
  res.json({
    paymentProvider: paymentProvider(),
    razorpayKeyId: paymentProvider() === "razorpay" ? process.env.RAZORPAY_KEY_ID : null,
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/shows", showRoutes); // public: list and read concerts
app.use("/api/seats", seatRoutes); // public: anyone can look at the seat map
app.use("/api/bookings", bookingRoutes); // protected
app.use("/api/tickets", ticketRoutes); // protected: owner's QR codes, staff scan
app.use("/api/favorites", favoriteRoutes); // protected
app.use("/api/admin", adminRoutes); // admin only
app.use("/api/payments", paymentRoutes); // Razorpay webhook

app.use(notFound);
app.use(errorHandler);

export default app;