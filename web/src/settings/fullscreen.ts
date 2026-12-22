// Fullscreen (E-50): only where the browser offers it (not Safari on the iPhone).

import { useEffect, useState } from "preact/hooks";

interface WebkitDocument {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}
interface WebkitElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function fullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.fullscreenEnabled || (document as WebkitDocument).webkitFullscreenEnabled);
}

export function isFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.fullscreenElement || (document as WebkitDocument).webkitFullscreenElement);
}

export async function toggleFullscreen(): Promise<void> {
  const doc = document as Document & WebkitDocument;
  const root = document.documentElement as HTMLElement & WebkitElement;
  try {
    if (isFullscreen()) await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
    else await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen?.());
  } catch {
    // refused by the browser (e.g. no user gesture): nothing to do
  }
}

/** Current fullscreen state, updated when it changes (also via Esc or the system gesture). */
export function useFullscreen(): boolean {
  const [on, setOn] = useState(isFullscreen());
  useEffect(() => {
    const update = () => setOn(isFullscreen());
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("webkitfullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("webkitfullscreenchange", update);
    };
  }, []);
  return on;
}
