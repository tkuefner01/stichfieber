// The status line (E-55): who acts and what happens, from the server view only.

import type { View } from "../net/protocol";
import { t } from "../texts/de";

function nameOfSeat(view: View, seat: number, meSeat: number | null): string {
  if (seat === meSeat) return t.game.you;
  return view.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?";
}

export interface StatusParts {
  name: string | null; // shown bold in front, null for texts about me
  rest: string;
  mine: boolean; // it is my turn
}

/**
 * E-55: one line for whoever acts. Right after a trick the winner leads, so the line says both:
 * "Otto sticht · spielt aus …". All of it comes from the server view.
 */
export function statusParts(view: View, meSeat: number | null): StatusParts {
  const none: StatusParts = { name: null, rest: "", mine: false };
  const last = view.letzter_stich;
  const trickJustTaken = last !== null && view.stich.length === 0 && (view.phase === "stiche" || view.phase === "wertung" || view.phase === "ende");
  if (trickJustTaken && (view.am_zug === last.gewinner || view.am_zug === null)) {
    const leads = view.am_zug !== null;
    if (last.gewinner === meSeat) return { name: null, rest: t.game.trickMine, mine: leads };
    const winner = nameOfSeat(view, last.gewinner, meSeat);
    return { name: winner, rest: leads ? t.game.trickTakenLeads : t.game.trickTaken, mine: false };
  }
  if (view.am_zug === null) return none;
  const actor = view.spieler.find((p) => p.sitz === view.am_zug);
  if (actor?.vertreten)
    return view.am_zug === meSeat ? { name: null, rest: t.game.standInMeStatus, mine: false } : { name: null, rest: t.game.standIn(actor.spitzname), mine: false };
  if (view.am_zug === meSeat) return { name: null, rest: t.game.yourTurn, mine: true };
  const name = nameOfSeat(view, view.am_zug, meSeat);
  if (actor?.computer) return { name, rest: t.game.thinkingRest, mine: false };
  switch (view.phase) {
    case "trumpf":
      return { name, rest: t.game.trumpWaitRest, mine: false };
    case "tauschen":
      return { name, rest: t.game.exchangeWaitRest, mine: false };
    case "entscheiden":
      return { name, rest: t.game.thinkingRest, mine: false };
    case "stiche":
      return { name, rest: t.game.playWaitRest, mine: false };
    default:
      return { name, rest: t.game.waitingRest, mine: false };
  }
}
