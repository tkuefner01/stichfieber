// Design systems (E-49): the look of the app; rules, texts and flows stay the same.

import type { Point } from "../lib/table";
import type { Theme, ThemeId } from "../settings/themes";

export type DesignId = "stichfieber" | "fieberglas" | "nachtrunde" | "klar";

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
   *  a scale with the ice crystal on the left (Nachtrunde), or just the number (Klar). */
  fever: "segmente" | "roehre" | "skala" | "zahl";
  /** Size of the hand cards on the phone (1 = 118 × 182 px). */
  handScale: number;
  /** E-61: show only what is needed to play, never move anything. */
  reduced?: boolean;
  /** Seats and played cards on the table for the places of the players (E-32, E-78). */
  table?(places: (number | null | undefined)[], turn: number): TablePlace[]; // reduced designs have columns instead (E-63)
}
