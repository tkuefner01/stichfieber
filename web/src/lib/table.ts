// Geometry of the round table (E-32, E-53): a large felt oval, seats on its rim, first seat at
// the bottom, then clockwise as the game goes (docs/spielregeln.md: "im Uhrzeigersinn").

import type { TablePlace } from "../designs/types";
import { PLACES } from "./places";

export interface Point {
  x: number; // percent of the width
  y: number; // percent of the height
}

/** The felt oval in the table area, in percent; screens.css places .oval the same way. */
export const FELT = { left: 14, top: 9, width: 72, height: 82 };

/** Angle of a seat in screen coordinates (y down): 90° is the bottom, increasing is clockwise. */
export function seatAngle(index: number, count: number): number {
  return 90 + (index * 360) / count;
}

const round = (v: number) => Math.round(v * 100) / 100;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Centre of a seat in the table area: on the rim of the felt. */
export function seatPosition(index: number, count: number): Point {
  const a = rad(seatAngle(index, count));
  return { x: round(50 + 37 * Math.cos(a)), y: round(50 + 41 * Math.sin(a)) };
}

/** Centre of the card a seat plays, in percent of the felt: halfway towards that seat, tilted to it. */
export function trickOffset(index: number, count: number): Point & { rot: number } {
  const a = rad(seatAngle(index, count));
  const x = 50 + 16 * Math.cos(a); // table-area percent
  const y = 50 + 18 * Math.sin(a);
  return {
    x: round(((x - FELT.left) / FELT.width) * 100),
    y: round(((y - FELT.top) / FELT.height) * 100),
    rot: round(Math.cos(a) * -6),
  };
}

/** Where each place is shown (E-78), clockwise from the bottom. Seats stay on the rim; the corners
 *  are pushed apart so that name plates and cards of neighbours do not cover each other. */
const SEATS: Point[] = [
  { x: 50, y: 91 },
  { x: 20, y: 75 },
  { x: 13, y: 50 },
  { x: 20, y: 25 },
  { x: 50, y: 9 },
  { x: 80, y: 25 },
  { x: 87, y: 50 },
  { x: 80, y: 75 },
];
const CARDS: Point[] = [
  { x: 50, y: 69 },
  { x: 38.5, y: 67 },
  { x: 32, y: 50 },
  { x: 38.5, y: 33 },
  { x: 50, y: 31 },
  { x: 61.5, y: 33 },
  { x: 68, y: 50 },
  { x: 61.5, y: 67 },
];

function placeAt(slot: number): TablePlace {
  const card = CARDS[slot]!;
  return {
    seat: SEATS[slot]!,
    card: { x: round(((card.x - FELT.left) / FELT.width) * 100), y: round(((card.y - FELT.top) / FELT.height) * 100), rot: 0 },
  };
}

/** Seats and cards for every design that uses the shared table: on the chosen places (E-78),
 *  otherwise evenly spread. `turn` turns the table by so many eighths, clockwise. */
export function rimTable(places: (number | null | undefined)[], turn = 0): TablePlace[] {
  const count = places.length;
  return places.map((place, i) => {
    if (typeof place === "number") return placeAt((place + turn) % PLACES);
    const at = i + (turn * count) / PLACES;
    return { seat: seatPosition(at, count), card: trickOffset(at, count) };
  });
}
