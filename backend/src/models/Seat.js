import mongoose from "mongoose";

const seatSchema = new mongoose.Schema(
  {
    showId: { type: String, required: true },
    label: { type: String, required: true }, // e.g. "A-12-34" = section-row-number
    section: { type: String, required: true },
    row: { type: Number, required: true },
    number: { type: Number, required: true },
    price: { type: Number, required: true },
    status: {
      type: String,
      enum: ["available", "held", "sold"],
      default: "available",
    },
    holdId: { type: mongoose.Schema.Types.ObjectId, default: null }, // = booking _id
    heldBy: { type: String, default: null },
    holdExpiresAt: { type: Date, default: null },
    soldTo: { type: String, default: null },
  },
  { timestamps: true }
);

// A seat exists once per show. This also makes lookups by label fast.
seatSchema.index({ showId: 1, label: 1 }, { unique: true });
seatSchema.index({ showId: 1, section: 1 });
seatSchema.index({ status: 1, holdExpiresAt: 1 }); // used by the expiry sweeper
seatSchema.index({ holdId: 1 });

// Use with $set to put a seat back on sale.
export const RELEASE = {
  status: "available",
  holdId: null,
  heldBy: null,
  holdExpiresAt: null,
};

export default mongoose.model("Seat", seatSchema);