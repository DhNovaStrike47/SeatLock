// One field for the 6-digit code. Digits only; pasting "123 456" works too.
export default function OtpInput({ value, onChange, disabled = false, autoFocus = false }) {
  return (
    <input
      className="otp-input"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      placeholder="000000"
      aria-label="6-digit code"
      value={value}
      disabled={disabled}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
  );
}