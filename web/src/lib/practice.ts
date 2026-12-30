/** Practice rounds (E-76): one sentence for the moment, from the server view only. */
import type { View } from "../net/protocol";
import { t } from "../texts";
import { parseCard } from "./cards";

export function practiceText(view: View): string | null {
  const P = t.practice;
  const seat = view.ich?.sitz ?? null;
  const me = view.spieler.find((p) => p.sitz === seat);
  const mine = view.am_zug !== null && view.am_zug === seat;
  const allowed = view.ich?.erlaubt ?? null;
  const rule = view.punkte_regel;
  const actor = view.spieler.find((p) => p.sitz === view.am_zug)?.spitzname ?? "?";
  switch (view.phase) {
    case "trumpf":
      return mine ? P.trump : P.trumpOther(actor);
    case "tauschen":
      if (!mine) return P.exchangeOther(actor);
      return allowed?.tauschen_max === 0 ? P.exchangeNone : P.exchange(allowed?.tauschen_max ?? 3);
    case "entscheiden":
      if (!mine) return P.decideOther(actor);
      return allowed?.entscheiden?.aussetzen ? P.decide(rule?.ohne_stich ?? 5) : P.mustPlay;
    case "stiche": {
      if (me?.aktiv === false) return P.watching;
      if (!mine) return P.trickOther(-(rule?.stich ?? -1));
      const led = view.stich[0];
      if (!led) return P.lead;
      const suit = parseCard(led.karte).suit;
      const suits = (view.ich?.hand ?? []).map((code) => parseCard(code).suit);
      if (suits.includes(suit)) return P.follow(t.suits[suit]);
      return view.trumpf && suits.includes(view.trumpf) ? P.trumpOrDiscard(t.suits[suit]) : P.discard(t.suits[suit]);
    }
    case "wertung": {
      const row = view.wertung?.sitze.find((s) => s.sitz === seat);
      if (!row) return null;
      if (!row.aktiv) return P.scoreOut;
      return row.stiche === 0 ? P.scoreNone(row.punkte) : P.scoreTricks(row.stiche, -row.punkte);
    }
    case "ende":
      return P.over;
    default:
      return null;
  }
}
