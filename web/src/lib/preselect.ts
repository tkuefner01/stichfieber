/**
 * Choosing cards before it is my turn (E-64). The choice stays on this device; the server
 * learns about it only when the player confirms the move, and checks it as always.
 */
import type { CardCode, View } from "../net/protocol";

export const PLAN_EXCHANGE_MAX = 3; // R-05; cut down to what the server allows when my turn comes

type PlanView = Pick<View, "phase" | "am_zug" | "spieler" | "ich">;

/** What I can already choose while others act; null on my own turn and when nothing is to come. */
export function planning(view: PlanView): "karte" | "tauschen" | null {
  const seat = view.ich?.sitz ?? null;
  if (seat === null || view.am_zug === seat || view.ich?.vertreten) return null;
  if (view.phase === "stiche") {
    const active = view.spieler.find((p) => p.sitz === seat)?.aktiv !== false;
    return active && view.ich!.hand.length > 0 ? "karte" : null;
  }
  if (view.phase === "tauschen" && view.am_zug !== null) {
    // Swapping starts left of the first player, who comes last: have I had my turn?
    const first = view.spieler.find((p) => p.erster)?.sitz ?? null;
    if (first === null) return null;
    const n = view.spieler.length;
    const place = (s: number) => (s - first - 1 + n) % n;
    return place(seat) > place(view.am_zug) ? "tauschen" : null;
  }
  return null;
}

/** The part of a choice that is still possible in this view. */
export function keepChoice(chosen: CardCode[], view: Pick<View, "phase" | "ich">): CardCode[] {
  const allowed = view.ich?.erlaubt;
  const inHand = chosen.filter((c) => view.ich?.hand.includes(c));
  if (view.phase === "stiche") return inHand.filter((c) => !allowed?.karten || allowed.karten.includes(c)).slice(0, 1);
  if (view.phase === "tauschen") return inHand.slice(0, allowed?.tauschen_max ?? PLAN_EXCHANGE_MAX);
  return [];
}
