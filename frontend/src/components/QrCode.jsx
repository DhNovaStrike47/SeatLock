import { useMemo } from "react";
import qrcode from "qrcode-generator";

// Draws a QR code as an SVG, so it stays sharp on screen and on paper. No network needed.
export default function QrCode({ value, size = 104, label = "Ticket QR code" }) {
  const { path, count } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      }
    }
    return { path: d, count: n };
  }, [value]);

  const pad = 3; // white border around the code (scanners need it)
  const box = count + pad * 2;

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${box} ${box}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect x={-pad} y={-pad} width={box} height={box} fill="#fff" />
      <path d={path} fill="#0b1020" />
    </svg>
  );
}