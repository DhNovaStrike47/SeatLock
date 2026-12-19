

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./ConfirmDialog.css";

// A small "are you sure?" pop-up that uses the same look as the login pop-up.
// Esc, a click outside the card and the Cancel button all cancel. Tab stays inside the pop-up.
//   <ConfirmDialog title="..." text="..." confirmLabel="Log out" cancelLabel="Stay logged in"
//                  onConfirm={...} onCancel={...} />
export default function ConfirmDialog({ title, text, icon, confirmLabel = "Confirm", cancelLabel = "Cancel", onConfirm, onCancel }) {
  const cancelBtn = useRef(null);
  const confirmBtn = useRef(null);
  const cancelRef = useRef(onCancel); // always the latest function, without restarting the effect below

  useEffect(() => {
    cancelRef.current = onCancel;
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelRef.current();
      } else if (e.key === "Tab") {
        const first = cancelBtn.current;
        const last = confirmBtn.current;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind does not scroll
    cancelBtn.current?.focus(); // the safe choice is focused, so a stray Enter does not log anyone out
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, []);

  return createPortal(
    <div
      className="au-modal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="au-card au-card-modal confirm-card">
        {icon && (
          <div className="confirm-icon" aria-hidden="true">
            {icon}
          </div>
        )}
        <h2 className="au-title" id="confirm-title">
          {title}
        </h2>
        <p className="au-sub" id="confirm-text">
          {text}
        </p>
        <div className="confirm-actions">
          <button type="button" ref={cancelBtn} className="btn ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" ref={confirmBtn} className="btn primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}