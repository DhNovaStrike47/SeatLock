import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { scanTicket, ticketsForOwner } from "../services/ticket.service.js";

// GET /api/tickets/booking/:bookingId : the owner's QR codes and whether each is USED or EXPIRED
export const bookingTickets = asyncHandler(async (req, res) => {
  res.json(await ticketsForOwner(req.params.bookingId, req.user.id));
});

// POST /api/tickets/scan   body: { code, showId }   (staff only)
export const scan = asyncHandler(async (req, res) => {
  const { code, showId } = req.body || {};
  if (typeof code !== "string" || !code.trim() || code.length > 200) {
    throw new HttpError(400, "Send the ticket code");
  }
  res.json(
    await scanTicket({
      code,
      showId: typeof showId === "string" && showId ? showId : undefined,
      staffId: req.user.id,
    })
  );
});