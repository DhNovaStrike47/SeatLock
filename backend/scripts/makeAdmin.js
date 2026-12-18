import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import User from "../src/models/User.js";

const email = process.argv[2]?.toLowerCase().trim();
if (!email) {
  console.log("Usage: node scripts/makeAdmin.js you@example.com");
  process.exit(1);
}

await connectDB();
const user = await User.findOneAndUpdate({ email }, { $set: { role: "admin" } }, { new: true });
console.log(
  user
    ? `${user.email} is now an admin. Log out and log in again in the browser.`
    : "No user with that email. Register in the app first."
);
await mongoose.disconnect();