import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    // showIds of the concerts this person saved with the heart button (the favourites API reads and writes this)
    favorites: { type: [String], default: [] },
    // set before old bookings are deleted, so the first-booking discount is not given twice
    hasBooked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);