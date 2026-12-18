import { useState } from "react";

function Poster({ src, alt, className }) {
  const [state, setState] = useState("loading"); // loading | ready | error
  if (state === "error") return null;
  return (
    <>
      {state === "loading" && <span className="poster-skel" aria-hidden="true" />}
      <img
        className={`poster-img ${state === "ready" ? "ready" : ""} ${className}`}
        src={src}
        alt={alt}
        decoding="async"
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
      />
    </>
  );
}

// key={src} restarts the loading effect whenever the picture changes
export default function PosterImage({ src, alt = "", className = "" }) {
  if (!src) return null;
  return <Poster key={src} src={src} alt={alt} className={className} />;
}