import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import Seat from "../src/models/Seat.js";
import Booking from "../src/models/Booking.js";

const SHOW_ID = process.argv[2] || "show-1";
const TIERS = "ABCDEFGHIJ".split(""); // A = closest to the stage
const BLOCKS_PER_TIER = 10; // sections A1..A10, B1..B10, ... J1..J10
const ROWS = 20;
const SEATS_PER_ROW = 25; // 100 sections x 20 x 25 = 50,000 seats
const BATCH = 5000;

const priceFor = (tierIndex) => (tierIndex < 2 ? 5000 : tierIndex < 5 ? 3500 : 2000);

async function run() {
  await connectDB();
  await Seat.syncIndexes();
  await Seat.deleteMany({ showId: SHOW_ID });
  await Booking.deleteMany({ showId: SHOW_ID }); // old bookings point at old seats

  let batch = [];
  let total = 0;

  for (let t = 0; t < TIERS.length; t++) {
    for (let block = 1; block <= BLOCKS_PER_TIER; block++) {
      const section = `${TIERS[t]}${block}`;
      for (let row = 1; row <= ROWS; row++) {
        for (let number = 1; number <= SEATS_PER_ROW; number++) {
          batch.push({
            showId: SHOW_ID,
            label: `${section}-${row}-${number}`, // e.g. A1-5-12
            section,
            row,
            number,
            price: priceFor(t),
          });
          if (batch.length === BATCH) {
            await Seat.insertMany(batch, { ordered: false });
            total += batch.length;
            console.log(`Inserted ${total} seats...`);
            batch = [];
          }
        }
      }
    }
  }
  if (batch.length) {
    await Seat.insertMany(batch, { ordered: false });
    total += batch.length;
  }

  console.log(`Done. ${total} seats created for ${SHOW_ID}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});