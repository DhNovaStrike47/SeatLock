import { naturalCompare } from "../api/client";

// A 10 x 10 overview of the venue. Row = tier (A is closest to the stage),
// colour = how many seats are still free in that section.
export default function SectionPicker({ summary, section, onSelect }) {
  const names = Object.keys(summary).sort(naturalCompare);

  const tiers = {};
  for (const name of names) (tiers[name[0]] ||= []).push(name);

  return (
    <div className="picker">
      {Object.entries(tiers).map(([tier, list]) => (
        <div className="picker-row" key={tier}>
          <span className="picker-tier">{tier}</span>
          {list.map((name) => {
            const s = summary[name];
            const ratio = s.total ? s.available / s.total : 0;
            const level = ratio === 0 ? "none" : ratio < 0.2 ? "low" : ratio < 0.6 ? "mid" : "high";
            return (
              <button
                key={name}
                type="button"
                className={`pick ${level} ${name === section ? "active" : ""}`}
                title={`Section ${name}: ${s.available} of ${s.total} free`}
                onClick={() => onSelect(name)}
              >
                {name.slice(1)}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}