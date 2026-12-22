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

// ---- Design "Fieberglas" (E-49): tube, chips and seat bars instead of 20 segments.

export type FeverTier = "heiss" | "warm" | "mild" | "kuehl" | "eis";

/** Fieberglas tiers: 16+ hot (also overheated), 10-15 warm, 5-9 mild, 1-4 cool, 0 ice. */
export function feverTier(points: number): FeverTier {
  if (points <= 0) return "eis";
  if (points <= 4) return "kuehl";
  if (points <= 9) return "mild";
  if (points <= 15) return "warm";
  return "heiss";
}

/** Marker on the tube in percent from the left: 20 points (hot) left, 0 (ice) right. */
export function tubePosition(points: number): number {
  const clamped = Math.min(Math.max(points, 0), SCALE_MAX);
  return Math.round((4 + ((SCALE_MAX - clamped) / SCALE_MAX) * 92) * 100) / 100;
}

/** Fill of a seat bar in percent: 25 points fill it, never below 8 % so it stays visible. */
export function barFill(points: number): number {
  return Math.min(Math.max((points / 25) * 100, 8), 100);
}

// ---- Design "Nachtrunde" (E-54): scale with the ice crystal on the left.

/** Marker on the scale in percent from the left: 0 points (ice) left, 20 and above right. */
export function scalePosition(points: number): number {
  const clamped = Math.min(Math.max(points, 0), SCALE_MAX);
  return Math.round((4 + (clamped / SCALE_MAX) * 92) * 100) / 100;
}
