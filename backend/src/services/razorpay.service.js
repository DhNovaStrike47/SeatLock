import crypto from "crypto";
import { HttpError } from "../middleware/errorHandler.js";

const API = "https://api.razorpay.com/v1";

const authHeader = () =>
  "Basic " +
  Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");

async function call(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Razorpay error:", res.status, data?.error);
    throw new HttpError(502, data?.error?.description || "Payment gateway error. Please try again.");
  }
  return data;
}

// Amounts go to Razorpay in paise (1 rupee = 100 paise)
export const createOrder = ({ amountInr, receipt, notes }) =>
  call("/orders", { amount: Math.round(amountInr * 100), currency: "INR", receipt, notes });

// No amount = full refund
export const refundPayment = (paymentId) => call(`/payments/${paymentId}/refund`, {});

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");

// signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) return false;
  return safeEqual(hmac(process.env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature);
}

// webhook signature = HMAC_SHA256(raw request body, webhook secret)
export function verifyWebhookSignature(rawBody, signature) {
  if (!rawBody || !signature || !process.env.RAZORPAY_WEBHOOK_SECRET) return false;
  return safeEqual(hmac(process.env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature);
}