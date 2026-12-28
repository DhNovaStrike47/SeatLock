import "dotenv/config"; // must stay the first import
import http from "http";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { initSocket } from "./sockets/index.js";
import { startExpirySweeper } from "./jobs/expireHolds.js";
import { startShowCleanup } from "./jobs/purgeOldShows.js";
import Checkin from "./models/Admission.js";
import Otp from "./models/Otp.js";

const PORT = process.env.PORT || 5000;

async function start() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set in .env");

  // With real payments on, the Razorpay keys must exist before we accept any request
  if (process.env.PAYMENT_PROVIDER === "razorpay") {
    for (const key of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
      if (!process.env[key]) throw new Error(`${key} is not set in .env`);
    }
  }

  await connectDB();
  // "a ticket works once" and "one live code per person" depend on unique indexes: make sure they exist
  await Promise.all([Checkin.init(), Otp.init()]);

  const server = http.createServer(app);
  initSocket(server);
  startExpirySweeper(10_000);
  startShowCleanup(); // removes concerts that ended more than CLEANUP_DAYS ago

  server.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
    console.log(`Payment provider: ${process.env.PAYMENT_PROVIDER === "razorpay" ? "razorpay (test/live keys)" : "mock"}`);
  });
}

start().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});