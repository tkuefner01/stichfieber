/** Help in the game (E-56): which part of the rules fits the moment, and why a move is not allowed. */
import type { Phase } from "../net/protocol";

export type RuleSection = "ziel" | "ablauf" | "tauschen" | "aussetzen" | "stiche" | "wertung" | "karten" | "zeichen";

/** Order of the sections in the rules sheet. */
export const SECTIONS: RuleSection[] = ["ziel", "ablauf", "tauschen", "aussetzen", "stiche", "wertung", "karten", "zeichen"];

/** The section the rules sheet opens at in this phase; none outside a room. */
export function helpSection(phase: Phase | null): RuleSection {
  switch (phase) {
    case "trumpf":
      return "ablauf";
    case "tauschen":
      return "tauschen";
    case "entscheiden":
      return "aussetzen";
    case "stiche":
      return "stiche";
    case "wertung":
      return "wertung";
    default:
      return "ziel";
  }
}

/** The section that explains a rule identifier (docs/technisches-konzept.md, R-01 to R-15). */
export function ruleSection(rule: string | null | undefined): RuleSection | null {
  const n = rule ? Number(/^R-(\d\d)$/.exec(rule)?.[1]) : NaN;
  if (!Number.isFinite(n)) return null;
  if (n === 1) return "karten";
  if (n <= 4) return "stiche";
  if (n <= 7) return "tauschen";
  if (n <= 11) return "aussetzen";
  if (n <= 13) return "wertung";
  if (n === 14) return "ziel";
  return "ablauf";
}

const OPEN_EVENT = "sf-regeln";

/** Open the rules sheet at a section, from anywhere (a hint, a link next to a button). */
export function openRules(section: RuleSection): void {
  window.dispatchEvent(new CustomEvent<RuleSection>(OPEN_EVENT, { detail: section }));
}

/** Listen for `openRules`; returns the function that stops listening. */
export function onOpenRules(listener: (section: RuleSection) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<RuleSection>).detail);
  window.addEventListener(OPEN_EVENT, handler);
  return () => window.removeEventListener(OPEN_EVENT, handler);
}
