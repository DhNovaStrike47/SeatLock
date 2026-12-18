import "dotenv/config";
import nodemailer from "nodemailer";

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
  console.error("SMTP_HOST, SMTP_USER and SMTP_PASS must all be filled in .env");
  process.exit(1);
}

const port = Number(SMTP_PORT) || 587;
const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port,
  secure: port === 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

try {
  await transporter.verify();
  console.log("Login OK: Gmail accepted your username and app password.");

  const info = await transporter.sendMail({
    from: MAIL_FROM || SMTP_USER,
    to: SMTP_USER,
    subject: "SeatLock test email",
    text: "If you can read this, email works.",
  });
  console.log("Test email sent:", info.messageId);
} catch (err) {
  console.error("Mail failed:", err.code || "", err.message);
  process.exit(1);
}