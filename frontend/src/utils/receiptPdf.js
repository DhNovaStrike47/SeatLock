import { formatDateTime, formatINR } from "../api/client";

// The built-in PDF fonts have no rupee sign, so amounts are printed as "Rs."
const clean = (v) => String(v ?? "").replace(/₹/g, "Rs. ").replace(/[^\x20-\x7E]/g, "?");
const esc = (v) => clean(v).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const hexToRgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3));
const money = (n) => clean(formatINR(n));

const text = (s, x, y, size = 10, bold = false, color = ["0.10", "0.10", "0.12"]) =>
  `BT /${bold ? "F2" : "F1"} ${size} Tf ${color.join(" ")} rg ${x} ${y} Td (${esc(s)}) Tj ET`;
const textRight = (s, xRight, y, size = 10, bold = false) =>
  text(s, Math.round(xRight - clean(s).length * size * 0.52), y, size, bold);
const rect = (x, y, w, h, color) => `${color.join(" ")} rg ${x} ${y} ${w} ${h} re f`;
const line = (x1, y1, x2, y2) => `0.85 0.85 0.88 RG 0.8 w ${x1} ${y1} m ${x2} ${y2} l S`;

function buildPdf(ops) {
  const content = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadReceipt({ booking, show, user }) {
  const accent = hexToRgb(show.accent || "#6366f1");
  const id = String(booking._id);
  const receiptNo = `RCP-${id.slice(-8).toUpperCase()}`;
  const ref = booking.paymentRef || booking.razorpayPaymentId || "-";
  const method = String(ref).startsWith("pay_") ? "Razorpay (online)" : "Demo gateway (test)";
  const items = (booking.items || []).slice(0, 12);
  const count = booking.seats.length;
  const seatWord = `seat${count > 1 ? "s" : ""}`;

  const ops = [];

  // header
  ops.push(rect(0, 752, 595, 90, accent));
  ops.push(text("SeatLock", 40, 800, 26, true, ["1", "1", "1"]));
  ops.push(text("PAYMENT RECEIPT", 40, 776, 11, false, ["1", "1", "1"]));
  ops.push(rect(455, 782, 100, 30, ["0.13", "0.70", "0.35"]));
  ops.push(text("PAID", 489, 792, 14, true, ["1", "1", "1"]));

  const label = (s, x, y) => text(s.toUpperCase(), x, y, 8, true, ["0.50", "0.50", "0.55"]);

  let y = 715;
  ops.push(label("Receipt no.", 40, y), text(receiptNo, 40, y - 15, 11));
  ops.push(label("Date paid", 300, y), text(formatDateTime(booking.paidAt || booking.updatedAt), 300, y - 15, 11));
  y -= 48;
  ops.push(label("Billed to", 40, y), text(user?.name || "-", 40, y - 15, 11));
  ops.push(label("Email", 300, y), text(user?.email || "-", 300, y - 15, 11));
  y -= 48;
  ops.push(label("Payment reference", 40, y), text(ref, 40, y - 15, 11));
  ops.push(label("Payment method", 300, y), text(method, 300, y - 15, 11));
  y -= 32;
  ops.push(line(40, y, 555, y));

  // concert
  y -= 28;
  ops.push(text(show.title, 40, y, 16, true));
  y -= 18;
  ops.push(text(show.coArtist ? `${show.artist}  with  ${show.coArtist}` : show.artist, 40, y, 11));
  y -= 18;
  ops.push(text(formatDateTime(show.startsAt), 40, y, 10));
  y -= 15;
  ops.push(
    text(`${show.venueName}, ${show.address}, ${show.city}${show.country ? `, ${show.country}` : ""}`, 40, y, 10)
  );
  y -= 28;

  // seats table
  ops.push(rect(40, y - 6, 515, 22, ["0.94", "0.94", "0.97"]));
  ops.push(text("SEAT", 48, y, 9, true), text("SECTION / ROW / NO.", 140, y, 9, true));
  ops.push(text("ATTENDEE", 290, y, 9, true), textRight("PRICE", 548, y, 9, true));
  y -= 24;
  for (const it of items) {
    ops.push(text(it.label, 48, y, 10, true));
    ops.push(text(`${it.section} / ${it.row} / ${it.number}`, 140, y, 10));
    ops.push(text(it.attendee || user?.name || "", 290, y, 10));
    ops.push(textRight(money(it.price), 548, y, 10));
    y -= 20;
    ops.push(line(40, y + 12, 555, y + 12));
  }

  // totals (with the first-booking discount when there was one)
  y -= 14;
  if (booking.discount > 0) {
    const subtotal = booking.subtotal || booking.amount + booking.discount;
    ops.push(text(`Subtotal (${count} ${seatWord})`, 290, y, 10));
    ops.push(textRight(money(subtotal), 548, y, 10));
    y -= 16;
    ops.push(text(`First booking offer (${booking.discountPercent || 10}% off)`, 290, y, 10));
    ops.push(textRight(`- ${money(booking.discount)}`, 548, y, 10));
    y -= 22;
  }
  ops.push(text(`Total paid (${count} ${seatWord})`, 290, y, 11, true));
  ops.push(textRight(money(booking.amount), 548, y, 13, true));

  // footer
  ops.push(line(40, 90, 555, 90));
  ops.push(text(`Booking id: ${id}`, 40, 72, 8, false, ["0.45", "0.45", "0.5"]));
  ops.push(text("This is a computer-generated receipt and needs no signature.", 40, 58, 8, false, ["0.45", "0.45", "0.5"]));
  ops.push(text("Keep it as proof of payment. Please carry a valid ID to the venue.", 40, 46, 8, false, ["0.45", "0.45", "0.5"]));

  const url = URL.createObjectURL(buildPdf(ops));
  const a = document.createElement("a");
  a.href = url;
  a.download = `SeatLock-Receipt-${id.slice(-6).toUpperCase()}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}