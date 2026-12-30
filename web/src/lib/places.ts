// Places at the real table (E-78): eight around the table, 0 at the bottom, then clockwise.
// The server keeps who sits where; how the tablet lies on the table is known only to the tablet.
import { useState } from "preact/hooks";

export const PLACES = 8;
const KEY = "stichfieber:tischdrehung";

/** Where people are shown before anybody chose a place; the server does the same (`_seat`). */
export function shownPlaces(places: (number | null | undefined)[]): number[] {
  return places.map((place, i) => place ?? Math.round((i * PLACES) / places.length));
}

/** True if two people sit on neighbouring places: the table then needs smaller cards. */
export function crowded(places: (number | null | undefined)[]): boolean {
  const taken = places.filter((p) => typeof p === "number");
  return taken.some((p) => taken.includes((p + 1) % PLACES));
}

export function parseTurn(raw: string | null): number {
  const turn = Number(raw);
  return Number.isInteger(turn) && turn > 0 && turn < PLACES ? turn : 0;
}

/** By how many places this tablet shows the table turned, and a function that turns it by one. */
export function useTableTurn(): [number, () => void] {
  const [turn, setTurn] = useState(() => parseTurn(localStorage.getItem(KEY)));
  return [
    turn,
    () => {
      const next = (turn + 1) % PLACES;
      localStorage.setItem(KEY, String(next));
      setTurn(next);
    },
  ];
}
