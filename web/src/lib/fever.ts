// Fever scale of the design system: 15-20 red, 9-14 orange, 3-8 yellow, 1-2 blue, 0 goal.

export type FeverLevel = "rot" | "orange" | "gelb" | "blau" | "ziel";

export const SCALE_MAX = 20;

export function feverLevel(points: number): FeverLevel {
  if (points <= 0) return "ziel";
  if (points <= 2) return "blau";
  if (points <= 8) return "gelb";
  if (points <= 14) return "orange";
  return "rot";
}

/** E-23: above 20 the thermometer is full and the real number is shown with "überhitzt". */
export function isOverheated(points: number): boolean {
  return points > SCALE_MAX;
}

export interface Segment {
  value: number; // 20 .. 1
  level: FeverLevel;
  on: boolean;
  current: boolean;
  height: number; // px at full size, encodes the level without colour
}

export function segments(points: number): Segment[] {
  const shown = Math.min(points, SCALE_MAX);
  const result: Segment[] = [];
  for (let value = SCALE_MAX; value >= 1; value--) {
    result.push({
      value,
      level: feverLevel(value),
      on: value <= shown,
      current: value === shown,
      height: 14 + 2 * value,
    });
  }
  return result;
}
