export default function ThemeToggle({ theme, onToggle }) {
  const light = theme === "light";
  return (
    <button
      type="button"
      className="theme-toggle"
      role="switch"
      aria-checked={light}
      aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
      title={light ? "Dark mode" : "Light mode"}
      onClick={onToggle}
    >
      <span className="tt-stars" aria-hidden="true">
        <i /><i /><i />
      </span>
      <span className="tt-knob">
        <span key={theme} className="tt-ico">
          {light ? "☀️" : "🌙"}
        </span>
      </span>
    </button>
  );
}