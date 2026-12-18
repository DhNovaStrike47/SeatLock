import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import Show from "../src/models/Show.js";
import Seat from "../src/models/Seat.js";

const showId = process.argv[2] || "show-1";

await connectDB();

if (await Show.findOne({ showId })) {
  console.log(`${showId} already has a concert page.`);
} else {
  const totalSeats = await Seat.countDocuments({ showId });
  if (!totalSeats) {
    console.log(`No seats found for ${showId}. Run "npm run seed" first, or create a concert in the admin page.`);
  } else {
    const startsAt = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    startsAt.setHours(19, 0, 0, 0);
    await Show.create({
      showId,
      title: "SeatLock Live",
      artist: "Featured Artist",
      description: "Edit this concert in the admin page.",
      startsAt,
      venueName: "Narendra Modi Stadium",
      address: "Motera",
      city: "Ahmedabad",
      bookingOpensAt: new Date(),
      bookingDeadline: new Date(startsAt.getTime() - 2 * 3600 * 1000),
      totalSeats,
      status: "published",
    });
    console.log(`Created concert page for ${showId} with ${totalSeats} seats. Edit it in the admin page.`);
  }
}
await mongoose.disconnect();