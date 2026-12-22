// Short notices for game events (toasts). The board shows most things already, so only
// what is easy to miss gets a notice – and every default move after a timeout (R-15).

import { cardName } from "../components/Card";
import type { GameEvent, SuitCode, View } from "../net/protocol";
import { t } from "../texts/de";

function nameOf(view: View | null, seat: unknown, meSeat: number | null): string {
  if (typeof seat !== "number") return "?";
  if (seat === meSeat) return t.game.you;
  return view?.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?";
}

export function eventText(event: GameEvent, view: View | null, meSeat: number | null): string | null {
  const d = event.daten;
  const mine = d.sitz === meSeat;
  const who = nameOf(view, d.sitz, meSeat);
  let text: string | null = null;
  switch (event.art) {
    case "trumpf_angesagt":
      if (!mine || event.standardzug) text = t.events.trumpDeclared(who, t.suits[d.farbe as SuitCode]);
      break;
    case "getauscht":
      if (!mine || event.standardzug) text = t.events.exchanged(who, Number(d.anzahl));
      break;
    case "stock_neu_gemischt":
      text = t.events.reshuffled;
      break;
    case "entschieden":
      if (!mine || event.standardzug) text = t.events.decided(who, Boolean(d.mitspielen));
      break;
    case "karte_gespielt":
      if (event.standardzug) text = t.events.played(who, cardName(String(d.karte)));
      break;
    case "stich_gewonnen":
      return null; // E-55: the status line says it ("Otto sticht · spielt aus …")
    default:
      return null;
  }
  if (text && event.standardzug) return t.events.withTimeout(text);
  return text;
}
