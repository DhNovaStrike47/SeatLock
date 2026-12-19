import mongoose from "mongoose";

// One row per pending code.
// - purpose "register": key = the email; name + passwordHash are kept until the code is entered
// - purpose "payment":  key = the booking id; verifiedAt is set once the right code was entered
// - purpose "login":    key = the email; the code asked for after a right password
// - purpose "reset":    key = the email; the code for "forgot password"
const otpSchema = new mongoose.Schema(
  {
    purpose: { type: String, enum: ["register", "payment", "login", "reset"], required: true },
    key: { type: String, required: true },
    userId: { type: String, default: null },
    email: { type: String, required: true },
    codeHash: { type: String, required: true }, // the code itself is never stored
    attempts: { type: Number, default: 0 }, // wrong and right tries; the code dies after a few
    name: { type: String },
    passwordHash: { type: String },
    verifiedAt: { type: Date, default: null },
    lastSentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

otpSchema.index({ purpose: 1, key: 1 }, { unique: true }); // one live code per purpose and key
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes the row when it expires

export default mongoose.model("Otp", otpSchema);