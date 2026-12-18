import nodemailer from "nodemailer";
import { HttpError } from "../middleware/errorHandler.js";

// =====================================================================================
// PREVIOUS CODE (Gmail / SMTP only), kept for reference and commented out.
// It does NOT work on Render's free plan, which blocks the SMTP ports 25, 465 and 587.
// =====================================================================================
// let transport = null;
//
// export const mailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
//
// function getTransport() {
//   if (!transport) {
//     const port = Number(process.env.SMTP_PORT) || 587;
//     transport = nodemailer.createTransport({
//       host: process.env.SMTP_HOST,
//       port,
//       secure: port === 465, // 465 = TLS from the start, 587 = STARTTLS
//       auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
//     });
//   }
//   return transport;
// }
//
// /**
//  * Sends an email and returns { delivered }.
//  * While developing (no SMTP_* settings in .env) the mail is printed in the backend terminal instead.
//  * In production that fallback is refused, so a code is never written to the logs.
//  */
// export async function sendMail({ to, subject, text, html }) {
//   if (!mailConfigured()) {
//     if (process.env.NODE_ENV === "production") {
//       throw new HttpError(503, "Email is not set up on the server. Please try again later.");
//     }
//     console.log(`\n[mail not configured, printing it here]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
//     return { delivered: false };
//   }
//   await getTransport().sendMail({
//     from: process.env.MAIL_FROM || `SeatLock <${process.env.SMTP_USER}>`,
//     to,
//     subject,
//     text,
//     html,
//   });
//   return { delivered: true };
// }


// =====================================================================================
// NEW CODE: sends through Brevo's HTTPS API (port 443), which Render's free plan allows.
//
// How emails are sent (first match wins):
//   1) BREVO_API_KEY is set  -> Brevo HTTPS API  (use this on Render)
//   2) SMTP_HOST/USER/PASS   -> plain SMTP with nodemailer (works on your own laptop / a paid host)
//   3) nothing configured    -> while developing, the mail is printed in the backend terminal.
//                               In production that fallback is refused, so a code is never logged.
// =====================================================================================

let transport = null;

const brevoConfigured = () => Boolean(process.env.BREVO_API_KEY);
const smtpConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

// True when at least one way of sending email is set up.
export const mailConfigured = () => brevoConfigured() || smtpConfigured();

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

// Turns MAIL_FROM ("SeatLock <me@gmail.com>" or just "me@gmail.com") into { name, email }.
function senderFromEnv() {
  const raw = (process.env.MAIL_FROM || process.env.SMTP_USER || "").trim();
  const m = raw.match(/^"?([^"<]*?)"?\s*<([^>]+)>$/);
  if (m) return { name: m[1].trim() || "SeatLock", email: m[2].trim() };
  return { name: "SeatLock", email: raw };
}

async function sendViaBrevo({ to, subject, text, html }) {
  const sender = senderFromEnv();
  if (!sender.email) {
    throw new HttpError(503, "Email sender is not set up on the server. Please try again later.");
  }

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": process.env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    // Brevo explains what is wrong in the body (bad key, sender not verified, ...). The key itself is never logged.
    const detail = await res.text().catch(() => "");
    console.error(`[mail] Brevo rejected the email (HTTP ${res.status}): ${detail.slice(0, 300)}`);
    throw new Error(`Brevo responded with HTTP ${res.status}`);
  }
}

/**
 * Sends an email and returns { delivered }.
 */
export async function sendMail({ to, subject, text, html }) {
  if (brevoConfigured()) {
    await sendViaBrevo({ to, subject, text, html });
    return { delivered: true };
  }

  if (smtpConfigured()) {
    await getTransport().sendMail({
      from: process.env.MAIL_FROM || `SeatLock <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    return { delivered: true };
  }

  if (process.env.NODE_ENV === "production") {
    throw new HttpError(503, "Email is not set up on the server. Please try again later.");
  }
  console.log(`\n[mail not configured, printing it here]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
  return { delivered: false };
}