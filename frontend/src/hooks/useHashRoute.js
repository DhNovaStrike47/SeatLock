import { useEffect, useState } from "react";

const read = () => window.location.hash.replace(/^#/, "") || "/";

export default function useHashRoute() {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => setPath(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return path;
}