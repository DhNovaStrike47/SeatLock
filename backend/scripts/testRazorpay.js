import "dotenv/config";

const id = process.env.RAZORPAY_KEY_ID;
const secret = process.env.RAZORPAY_KEY_SECRET;
console.log("Key id:", id, "| secret length:", secret?.length);

const res = await fetch("https://api.razorpay.com/v1/orders", {
  method: "POST",
  headers: {
    Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ amount: 50000, currency: "INR", receipt: "test_1" }),
});
console.log(res.status, await res.text());