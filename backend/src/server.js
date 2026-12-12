import "dotenv/config"; // must stay the first import
import http from "http";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { initSocket } from "./sockets/index.js";
import { startExpirySweeper } from "./jobs/expireHolds.js";

const PORT = process.env.PORT || 5000;

async function start() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set in .env");

  await connectDB();

  const server = http.createServer(app);
  initSocket(server);
  startExpirySweeper(10_000);

  server.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});