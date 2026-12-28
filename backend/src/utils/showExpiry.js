import { validUntil } from "../services/ticket.service.js";

// The concert is over once its tickets stop working (start time + TICKET_VALID_HOURS_AFTER_START)
export const isOver = (show) => new Date() > validUntil(show);