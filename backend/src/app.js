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

// Behind a hosting proxy (Render and similar) every request reaches this app THROUGH one or more proxies.
// Without this setting every visitor looks like the proxy itself, so the per-visitor limits
// (login attempts, emailed codes, ...) would be shared by ALL users of the site.
// TRUST_PROXY_HOPS = how many proxies sit in front of the app. Default: 1 in production, 0 on your own computer.
// Not sure about the number? See SHOW_CLIENT_IP below.
const hops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? "", 10);
app.set("trust proxy", Number.isInteger(hops) && hops >= 0 ? hops : process.env.NODE_ENV === "production" ? 1 : 0);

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

// Temporary helper to find the right TRUST_PROXY_HOPS: set SHOW_CLIENT_IP=true, open /api/my-ip on a phone
// (mobile data), and compare "ip" with your real public address. Raise TRUST_PROXY_HOPS until they match,
// then remove SHOW_CLIENT_IP again.
if (process.env.SHOW_CLIENT_IP === "true") {
  app.get("/api/my-ip", (req, res) =>
    res.json({ ip: req.ip, forwardedFor: req.get("x-forwarded-for") || null, trustProxyHops: app.get("trust proxy") })
  );
}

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