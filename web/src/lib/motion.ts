// Animation helpers (FLIP with the Web Animations API). All are no-ops when motion is off (E-29).

import { motionEnabled } from "../settings/settings";

export const FLIP_MS = 450;
export const FLIP_STAGGER_MS = 150;
export const SLIDE_MS = 300;
export const FLY_MS = 350;
export const TRICK_HOLD_MS = 1400; // E-40: the winner is shown before the trick glides away
export const TRICK_AWAY_MS = 400;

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

let layer: HTMLElement | null = null;

/** Fixed layer above everything for flying copies; never takes touches. */
function overlay(): HTMLElement {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement("div");
  layer.className = "flug-ebene";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  return layer;
}

export interface FlightOptions {
  ms?: number;
  delay?: number;
  fadeOut?: boolean; // the copy fades while landing (trick to the winner)
  hideOriginal?: boolean; // hide `el` while its copy flies (card into the trick)
}

/**
 * Fly a copy of `el` from box `from` to box `to` (viewport coordinates) in the overlay.
 * Resolves when it has landed; resolves at once when motion is off.
 */
export function flyCopy(el: HTMLElement, from: Box, to: Box, opts: FlightOptions = {}): Promise<void> {
  if (!motionEnabled() || typeof el.animate !== "function") return Promise.resolve();
  const { ms = FLY_MS, delay = 0, fadeOut = false, hideOriginal = false } = opts;
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-karte");
  copy.removeAttribute("data-testid");
  copy.style.setProperty("--k", getComputedStyle(el).getPropertyValue("--k"));
  Object.assign(copy.style, {
    position: "absolute",
    left: `${from.left}px`,
    top: `${from.top}px`,
    margin: "0",
    transformOrigin: "top left",
    transition: "none",
    visibility: "visible", // the original may already be hidden
  });
  overlay().appendChild(copy);
  const base = boxOf(copy);
  const at = (box: Box) =>
    `translate(${box.left - from.left}px, ${box.top - from.top}px) scale(${box.width / base.width}, ${box.height / base.height})`;
  const flight = copy.animate(
    [
      { transform: at(from), opacity: 1 },
      { transform: at(to), opacity: fadeOut ? 0 : 1 },
    ],
    { duration: ms, delay, easing: "cubic-bezier(.3,.7,.2,1)", fill: "both" },
  );
  const hidden = hideOriginal ? el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms + delay }) : null;
  return new Promise((resolve) => {
    const done = () => {
      copy.remove();
      hidden?.cancel();
      resolve();
    };
    flight.onfinish = done;
    flight.oncancel = done;
  });
}

/** Slide by an offset that the element has already left behind (positions inside a container). */
export function slideBy(el: HTMLElement, dx: number, dy: number, ms = SLIDE_MS): void {
  if (!motionEnabled() || typeof el.animate !== "function") return;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: ms, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// Where my card lay in the hand just before I played it; consumed by the board.
const rects = new Map<string, { box: Box; at: number }>();
const REMEMBER_MS = 3000;

export function rememberBox(key: string, el: Element): void {
  rects.set(key, { box: boxOf(el), at: Date.now() });
}

export function takeBox(key: string): Box | undefined {
  const entry = rects.get(key);
  rects.delete(key);
  return entry && Date.now() - entry.at < REMEMBER_MS ? entry.box : undefined;
}
