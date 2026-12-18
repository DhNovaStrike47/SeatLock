import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import TicketCard from "./TicketCard.jsx";

// Mount this component to open the print dialog for one booking's tickets.
export default function PrintTickets({ booking, show, buyer, onDone }) {
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    const finish = () => doneRef.current?.();
    window.addEventListener("afterprint", finish, { once: true });
    const timer = setTimeout(() => window.print(), 150);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, []);

  return createPortal(
    <div className="print-sheet">
      {booking.items.map((item, i) => (
        <TicketCard key={item.label} show={show} item={item} booking={booking} buyer={buyer} index={i} />
      ))}
    </div>,
    document.body
  );
}