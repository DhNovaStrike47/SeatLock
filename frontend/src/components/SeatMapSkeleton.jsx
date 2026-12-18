export default function SeatMapSkeleton({ rows = 20, cols = 25 }) {
  return (
    <div className="seatmap">
      <div className="stage">STAGE</div>
      <div className="seatmap-scroll">
        {Array.from({ length: rows }, (_, r) => (
          <div className="seat-row" key={r}>
            <span className="row-label" />
            <div className="row-seats">
              {Array.from({ length: cols }, (_, c) => (
                <span className="seat skel" key={c} style={{ animationDelay: `${(r + c) * 25}ms` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}