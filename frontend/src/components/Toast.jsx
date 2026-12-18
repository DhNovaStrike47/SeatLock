import { useEffect } from "react";

const ICONS = { error: "⚠️", info: "ℹ️", success: "✅" };

export default function Toast({ notice, onClose }) {
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(onClose, notice.type === "error" ? 7000 : 4500);
    return () => clearTimeout(id);
  }, [notice, onClose]);

  if (!notice) return null;
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <div className={`toast ${notice.type}`}>
        <span>{ICONS[notice.type] || "ℹ️"}</span>
        <p>{notice.text}</p>
        <button type="button" onClick={onClose} aria-label="Dismiss">×</button>
      </div>
    </div>
  );
}