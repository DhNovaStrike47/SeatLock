import mongoose from "mongoose";

// One row per ticket that has been let in. The unique index is what makes a ticket single-use:
// a second insert for the same ticket fails, even if two gates scan it at the same moment.
const admissionSchema = new mongoose.Schema({
  bookingId: { type: String, required: true },
  idx: { type: Number, required: true }, // position of the seat inside the booking
  showId: { type: String, required: true },
  label: { type: String, default: "" },
  usedBy: { type: String, default: null }, // staff user id
  usedAt: { type: Date, default: Date.now },
});

admissionSchema.index({ bookingId: 1, idx: 1 }, { unique: true });
admissionSchema.index({ showId: 1, usedAt: -1 });

export default mongoose.model("Admission", admissionSchema);