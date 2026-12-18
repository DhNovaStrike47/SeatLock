export const paymentProvider = () =>
  process.env.PAYMENT_PROVIDER === "razorpay" ? "razorpay" : "mock";