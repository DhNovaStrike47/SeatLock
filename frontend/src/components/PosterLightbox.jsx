import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function PosterLightbox({ src, title, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  return createPortal(
    <div className="lightbox" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <button className="lightbox-x" onClick={onClose} aria-label="Close">×</button>
      <img src={src} alt={title} onClick={(e) => e.stopPropagation()} />
    </div>,
    document.body
  );
}