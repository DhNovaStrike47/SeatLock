import nodemailer from "nodemailer";
import { HttpError } from "../middleware/errorHandler.js";

let transport = null;

export const mailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = TLS from the start, 587 = STARTTLS
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

/**
 * Sends an email and returns { delivered }.
 * While developing (no SMTP_* settings in .env) the mail is printed in the backend terminal instead.
 * In production that fallback is refused, so a code is never written to the logs.
 */
export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "Email is not set up on the server. Please try again later.");
    }
    console.log(`\n[mail not configured, printing it here]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return { delivered: false };
  }
  await getTransport().sendMail({
    from: process.env.MAIL_FROM || `SeatLock <${process.env.SMTP_USER}>`,
    to,
    subject,
    text,
    html,
  });
  return { delivered: true };
}