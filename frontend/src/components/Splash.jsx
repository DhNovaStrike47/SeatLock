export default function Splash({ text = "Loading...", inline = false }) {
  return (
    <div className={`splash ${inline ? "inline" : ""}`}>
      <div className="splash-logo">🎤</div>
      <div className="loader-bars" aria-hidden="true">
        <span /><span /><span /><span /><span />
      </div>
      <p>{text}</p>
    </div>
  );
}