import mongoose from "mongoose";

const layoutSchema = new mongoose.Schema(
  {
    prefix: { type: String, required: true }, // one letter A..Z = a tier
    count: { type: Number, required: true }, // sections in the tier: A1..A<count>
    rows: { type: Number, required: true },
    seatsPerRow: { type: Number, required: true },
    price: { type: Number, required: true },
  },
  { _id: false }
);

const showSchema = new mongoose.Schema(
  {
    showId: { type: String, required: true, unique: true }, // used by seats and bookings
    title: { type: String, required: true, trim: true, maxlength: 100 },
    artist: { type: String, required: true, trim: true, maxlength: 100 },
    coArtist: { type: String, default: "", trim: true, maxlength: 150 },
    description: { type: String, default: "", maxlength: 1000 },
    accent: { type: String, default: "#6366f1" }, // ticket colour

    // Poster image. select:false keeps the bytes out of normal queries and lists.
    imageData: { type: Buffer, select: false },
    imageType: { type: String, select: false },
    imageVersion: { type: Number, default: 0 }, // changes on every upload, refreshes browser caches

    startsAt: { type: Date, required: true },
    venueName: { type: String, required: true, trim: true, maxlength: 100 },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 60 },
    country: { type: String, default: "India", trim: true, maxlength: 60 },
    mapUrl: { type: String, default: "" }, // optional custom link; otherwise built from the address

    bookingOpensAt: { type: Date, required: true },
    bookingDeadline: { type: Date, required: true },
    maxSeatsPerBooking: { type: Number, default: 6, min: 1, max: 10 },

    layout: { type: [layoutSchema], default: [] },
    totalSeats: { type: Number, default: 0 },

    status: { type: String, enum: ["draft", "published", "cancelled"], default: "draft" },
    createdBy: { type: String, default: null },
  },
  { timestamps: true }
);

showSchema.index({ status: 1, startsAt: 1 });

export default mongoose.model("Show", showSchema);