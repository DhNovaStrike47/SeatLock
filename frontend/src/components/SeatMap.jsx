import { useMemo } from "react";
import Seat from "./Seat.jsx";

export default function SeatMap({ seats, selected, mine, onToggle }) {
  const rows = useMemo(() => {
    const byRow = new Map();
    for (const s of seats) {
      if (!byRow.has(s.row)) byRow.set(s.row, []);
      byRow.get(s.row).push(s);
    }
    return [...byRow.entries()].sort((a, b) => a[0] - b[0]);
  }, [seats]);

  return (
    <div className="seatmap">
      <div className="stage">STAGE</div>
      <div className="seatmap-scroll">
        {rows.map(([row, rowSeats], i) => (
          <div className="seat-row reveal" key={row} style={{ animationDelay: `${i * 25}ms` }}>
            <span className="row-label">{row}</span>
            <div className="row-seats">
              {rowSeats.map((s) => {
                const state = mine.has(s.label)
                  ? "mine"
                  : s.label in selected
                  ? "selected"
                  : s.status;
                return (
                  <Seat key={s.label} label={s.label} price={s.price} state={state} onToggle={onToggle} />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}