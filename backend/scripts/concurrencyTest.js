import "dotenv/config";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import Otp from "../src/models/Otp.js";

const BASE = process.env.API_URL || "http://localhost:5000/api";
const SHOW_ID = "show-1";
const LABEL = process.argv[2] || "J10-20-25";
const USERS = Number(process.argv[3]) || 200;

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET missing in .env");

// Test users do not need DB rows: the API trusts the signed token.
const tokenFor = (id) => jwt.sign({ sub: id, name: id }, process.env.JWT_SECRET, { expiresIn: "1h" });

async function post(path, body = {}, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

let failed = false;
function check(name, ok, info = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${info}`);
  if (!ok) failed = true;
}

async function main() {
  console.log("\nTest 0: no token");
  const anon = await post("/bookings/hold", { showId: SHOW_ID, seats: [LABEL] });
  check("request without login is rejected", anon.status === 401, `(status=${anon.status})`);

  console.log(`\nTest 1: ${USERS} users try to hold seat ${LABEL} at the same moment`);
  const holds = await Promise.all(
    Array.from({ length: USERS }, (_, i) =>
      post("/bookings/hold", { showId: SHOW_ID, seats: [LABEL] }, tokenFor(`user-${i}`))
    )
  );
  const winnerIndex = holds.findIndex((r) => r.status === 201);
  const winners = holds.filter((r) => r.status === 201);
  const conflicts = holds.filter((r) => r.status === 409);
  check("exactly one user gets the seat", winners.length === 1, `(winners=${winners.length})`);
  check("everyone else gets 409", conflicts.length === USERS - 1, `(409s=${conflicts.length})`);
  if (winners.length !== 1) {
    console.log("\nHint: the seat may already be sold from an earlier run. Try another label, e.g. J10-20-24");
    process.exit(1);
  }

  const booking = winners[0].data.booking;
  const ownerToken = tokenFor(`user-${winnerIndex}`);

  console.log("\nTest 2: a stranger tries to pay for someone else's booking");
  const stranger = await post(`/bookings/${booking._id}/pay`, {}, tokenFor("stranger"));
  check("stranger cannot pay your booking", stranger.status === 404, `(status=${stranger.status})`);

  console.log("\nTest 2b: the owner tries to pay WITHOUT confirming the emailed code");
  const noCode = await post(`/bookings/${booking._id}/pay`, {}, ownerToken);
  check("payment without the emailed code is refused", noCode.status === 403, `(status=${noCode.status})`);

  // Pretend the owner confirmed the emailed code (the proof is a row in the database)
  await connectDB();
  await Otp.updateOne(
    { purpose: "payment", key: String(booking._id) },
    {
      $set: {
        userId: `user-${winnerIndex}`,
        email: "test@example.com",
        codeHash: "test",
        verifiedAt: new Date(),
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    },
    { upsert: true }
  );

  console.log("\nTest 3: the owner sends the same pay request 5 times at once");
  const pays = await Promise.all(
    Array.from({ length: 5 }, () => post(`/bookings/${booking._id}/pay`, {}, ownerToken))
  );
  const charged = pays.filter((r) => r.status === 200 && r.data.replayed === false);
  check("payment is carried out once", charged.length === 1, `(charged=${charged.length})`);

  console.log("\nTest 4: holding a sold seat");
  const again = await post("/bookings/hold", { showId: SHOW_ID, seats: [LABEL] }, tokenFor("late-user"));
  check("sold seat cannot be held again", again.status === 409, `(status=${again.status})`);

  console.log(failed ? "\nSome checks FAILED" : "\nAll checks passed");
  await mongoose.disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});