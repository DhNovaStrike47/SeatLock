// size: "sm" (header) | "md" (login) | "lg" (welcome screen)
export default function Logo({ size = "sm" }) {
  return (
    <span className={`logo ${size}`}>
      <span className="logo-badge" aria-hidden="true">
        <i /><i /><i /><i />
      </span>
      <span className="logo-word">
        Seat<b>Lock</b>
      </span>
    </span>
  );
}