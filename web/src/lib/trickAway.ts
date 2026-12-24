// The finished trick glides to its winner (phone board and table, E-32).

import { useEffect, useState } from "preact/hooks";
import { motionEnabled } from "../settings/settings";
import type { View } from "../net/protocol";
import { boxOf, flyCopy, TRICK_AWAY_MS, TRICK_HOLD_MS, type Box } from "./motion";

/**
 * The last trick, if it belongs to the running round (someone has a trick already). In "wertung"
 * and "ende" it is the final trick, shown during the pause before the scores (app.tsx, E-58).
 */
export function lastTrickOf(view: View): View["letzter_stich"] {
  const inRound = view.phase === "stiche" || view.phase === "wertung" || view.phase === "ende";
  return inRound && view.spieler.some((p) => (p.stiche ?? 0) > 0) ? view.letzter_stich : null;
}

/**
 * A finished trick stays for a moment with its winner highlighted, then glides to the
 * winner's place (row on the phone board, seat at the table) and the board shows the line "Letzter Stich an …" (only with motion on;
 * without motion the trick stays in place until the next card, as before).
 * The last trick of a round (keep) stays where it is until the scores come (E-58).
 */
export function useTrickAway(
  board: { current: HTMLElement | null },
  lastKey: string | null,
  winner: number | null,
  live: boolean,
  target: (board: HTMLElement | null, seat: number) => Box | undefined,
  cardSelector: string,
  keep = false,
) {
  const [away, setAway] = useState<string | null>(null);
  useEffect(() => {
    if (!lastKey || winner === null || !live || keep || !motionEnabled()) return;
    let cancelled = false;
    const id = window.setTimeout(() => {
      const el = board.current;
      const to = target(el, winner);
      const cards = [...(el?.querySelectorAll<HTMLElement>(cardSelector) ?? [])];
      const flights = to
        ? cards.map((card, i) => {
            const from = boxOf(card);
            card.style.visibility = "hidden";
            return flyCopy(card, from, to, { ms: TRICK_AWAY_MS, delay: i * 40, fadeOut: true });
          })
        : [];
      void Promise.all(flights).then(() => !cancelled && setAway(lastKey));
    }, TRICK_HOLD_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [lastKey]);
  return away;
}

