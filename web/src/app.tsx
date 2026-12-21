import { useEffect, useState } from "preact/hooks";
import { Gallery } from "./gallery";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

export function App() {
  const hash = useHash();
  if (hash === "#galerie") return <Gallery />;
  return <h1>Stichfieber</h1>;
}
