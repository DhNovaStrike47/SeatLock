import crypto from "crypto";
import Otp from "../models/Otp.js";
import { HttpError } from "../middleware/errorHandler.js";
import { sendMail } from "./mail.service.js";

const MAX_ATTEMPTS = 5; // after this many tries the code is dead and a new one is needed
export const PAYMENT_PROOF_MINUTES = 15; // after the right code, the payment may start for this long

const codeMinutes = () => Number(process.env.OTP_MINUTES) || 10;
const resendSeconds = () => Number(process.env.OTP_RESEND_SECONDS) || 30;

const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

// Only a keyed hash is stored, so a copy of the database does not reveal live codes
const hashCode = (purpose, key, code) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${purpose}:${key}:${code}`).digest("hex");

function sameHash(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// "miniiii@gmail.com" -> "m*****@gmail.com"
export function maskEmail(email) {
  const [name = "", domain = ""] = String(email).split("@");
  return `${name.slice(0, 1)}${"*".repeat(Math.max(1, Math.min(name.length - 1, 5)))}@${domain}`;
}

const mailBody = (intro, code, minutes) => ({
  text: `${intro}\n\nYour code: ${code}\n\nIt works for ${minutes} minutes. If you did not ask for it, you can ignore this email.`,
  html:
    `<div style="font-family:Arial,sans-serif;max-width:420px">` +
    `<p>${intro}</p>` +
    `<p style="font-size:30px;letter-spacing:8px;font-weight:700;margin:18px 0">${code}</p>` +
    `<p style="color:#555">It works for ${minutes} minutes. If you did not ask for it, you can ignore this email.</p>` +
    `</div>`,
});

/**
 * Creates (or replaces) the code for purpose + key and emails it.
 * Asking again too soon is refused (429) so nobody can flood an inbox.
 */
export async function sendOtp({ purpose, key, email, userId = null, name, passwordHash, subject, intro }) {
  const now = new Date();

  const existing = await Otp.findOne({ purpose, key }).select("lastSentAt").lean();
  if (existing) {
    const wait = Math.ceil((existing.lastSentAt.getTime() + resendSeconds() * 1000 - now.getTime()) / 1000);
    if (wait > 0) {
      throw new HttpError(429, `Please wait ${wait} seconds before asking for a new code.`, { retryAfter: wait });
    }
  }

  const code = newCode();
  const minutes = codeMinutes();
  const fields = {
    email,
    userId,
    codeHash: hashCode(purpose, key, code),
    attempts: 0,
    verifiedAt: null,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + minutes * 60_000),
  };
  if (name !== undefined) fields.name = name;
  if (passwordHash !== undefined) fields.passwordHash = passwordHash;

  await Otp.findOneAndUpdate({ purpose, key }, { $set: fields }, { upsert: true });

  let delivered;
  try {
    ({ delivered } = await sendMail({ to: email, subject, ...mailBody(intro, code, minutes) }));
  } catch (err) {
    console.error("OTP email failed:", err.message);
    await Otp.deleteOne({ purpose, key }); // the person never got it, so do not keep it
    throw err instanceof HttpError ? err : new HttpError(502, "We could not send the email. Please try again.");
  }

  return { delivered, expiresInSeconds: minutes * 60, resendInSeconds: resendSeconds() };
}

/**
 * Checks a code. Every try is counted in ONE atomic update first, so many parallel guesses
 * cannot get more than MAX_ATTEMPTS tries. Returns the stored row when the code is right.
 */
export async function checkOtp({ purpose, key, code }) {
  if (!/^\d{6}$/.test(String(code ?? ""))) throw new HttpError(400, "Enter the 6-digit code.");

  const now = new Date();
  const doc = await Otp.findOneAndUpdate(
    { purpose, key, expiresAt: { $gt: now }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true }
  );

  if (!doc) {
    const old = await Otp.findOne({ purpose, key }).select("expiresAt attempts").lean();
    if (old && old.attempts >= MAX_ATTEMPTS && old.expiresAt > now) {
      throw new HttpError(429, "Too many wrong codes. Please request a new code.");
    }
    throw new HttpError(400, "This code has expired or was not sent. Please request a new one.");
  }

  if (!sameHash(doc.codeHash, hashCode(purpose, key, String(code)))) {
    const left = MAX_ATTEMPTS - doc.attempts;
    throw new HttpError(
      400,
      left > 0 ? `Wrong code. ${left} attempt${left === 1 ? "" : "s"} left.` : "Wrong code. Please request a new code."
    );
  }
  return doc;
}

// ---------- payment: proof that the right code was entered ----------

export async function markPaymentVerified(doc) {
  const now = Date.now();
  await Otp.updateOne(
    { _id: doc._id },
    { $set: { verifiedAt: new Date(now), expiresAt: new Date(now + PAYMENT_PROOF_MINUTES * 60_000) } }
  );
}

// Called before a payment starts. The browser cannot skip it: the server checks the proof itself.
export async function requirePaymentOtp({ bookingId, userId }) {
  const proof = await Otp.exists({
    purpose: "payment",
    key: String(bookingId),
    userId: String(userId),
    verifiedAt: { $ne: null },
    expiresAt: { $gt: new Date() },
  });
  if (!proof) {
    throw new HttpError(403, "Please confirm the code we email you before paying.", { otpRequired: true });
  }
}

export const clearPaymentOtp = (bookingId) => Otp.deleteOne({ purpose: "payment", key: String(bookingId) });