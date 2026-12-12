const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Mock payment gateway. Replace with Razorpay/Stripe in real life.
export async function chargePayment({ amount, userId, bookingId, forceFail = false }) {
  await sleep(400); // pretend network call

  const failRate = Number(process.env.PAYMENT_FAIL_RATE) || 0;
  if (forceFail || Math.random() < failRate) {
    throw new Error("Card declined (simulated)");
  }
  return { reference: `PAY-${bookingId}-${Date.now()}`, amount, userId };
}