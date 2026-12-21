// Animation helpers (FLIP with the Web Animations API). All are no-ops when motion is off (E-29).

import { motionEnabled } from "../settings/settings";

export const FLIP_MS = 450;
export const FLIP_STAGGER_MS = 150;
export const SLIDE_MS = 300;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

/** Let `el` glide from `from` (viewport box) to where it is now. */
export function flyFrom(el: HTMLElement, from: Box, ms = SLIDE_MS, fade = false): void {
  if (!motionEnabled() || typeof el.animate !== "function") return;
  const to = boxOf(el);
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const sx = to.width ? from.width / to.width : 1;
  const sy = to.height ? from.height / to.height : 1;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01) return;
  el.animate(
    [
      { transformOrigin: "top left", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: fade ? 0.4 : 1 },
      { transformOrigin: "top left", transform: "none", opacity: 1 },
    ],
    { duration: ms, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
}

/** Slide by an offset that the element has already left behind (positions inside a container). */
export function slideBy(el: HTMLElement, dx: number, dy: number, ms = SLIDE_MS): void {
  if (!motionEnabled() || typeof el.animate !== "function") return;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: ms, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// Where cards were last seen (e.g. my card in the hand before it flies into the trick).
const rects = new Map<string, Box>();

export function rememberBox(key: string, el: Element): void {
  rects.set(key, boxOf(el));
}

export function takeBox(key: string): Box | undefined {
  const box = rects.get(key);
  rects.delete(key);
  return box;
}
