// Design systems (E-49): the look of the app; rules, texts and flows stay the same.

import type { Point } from "../lib/table";
import type { Theme, ThemeId } from "../settings/themes";

export type DesignId = "stichfieber" | "fieberglas" | "nachtrunde";

export interface TablePlace {
  seat: Point; // centre of the seat, percent of the table area
  card: Point & { rot?: number }; // centre of the card this seat plays, optional tilt in degrees
}

export interface Design {
  id: DesignId;
  themes: Partial<Record<ThemeId, Theme>>;
  light: ThemeId; // "System" on a light phone
  dark: ThemeId; // "System" on a dark phone
  /** Fever display: 20 segments (Stichfieber), thin tube with chips and seat bars (Fieberglas),
   *  or a scale with the ice crystal on the left (Nachtrunde). */
  fever: "segmente" | "roehre" | "skala";
  /** Size of the hand cards on the phone (1 = 118 × 182 px). */
  handScale: number;
  /** Seats and played cards on the table (E-32): seat 0 at the bottom, then clockwise. */
  table(count: number): TablePlace[];
}
