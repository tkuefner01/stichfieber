import type { PlayerInfo, View } from "../net/protocol";
import { t } from "../texts/de";
import { Card } from "./Card";
import { Thermometer } from "./Thermometer";
import { TrumpIndicator } from "./TrumpIndicator";

interface BoardProps {
  view: View;
  meSeat: number | null;
}

export function nameOfSeat(view: View, seat: number | null | undefined, meSeat: number | null): string {
  if (seat === null || seat === undefined) return "";
  if (seat === meSeat) return t.game.you;
  return view.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?";
}

function playerNote(p: PlayerInfo, view: View): string {
  const parts: string[] = [];
  if (p.aktiv === false) parts.push(t.game.out);
  else if (view.phase === "stiche" || view.phase === "wertung") parts.push(t.game.tricks(p.stiche ?? 0));
  if (p.erster) parts.push(t.game.first);
  if (p.geber) parts.push(t.game.dealer);
  return parts.join(" · ");
}

/** Compact game field for phones: trump, current trick, all players with mini thermometer. */
export function CompactBoard({ view, meSeat }: BoardProps) {
  const showLast = view.stich.length === 0 && view.letzter_stich !== null && view.phase === "stiche";
  const plays = showLast ? view.letzter_stich!.karten : view.stich;
  return (
    <section class="sf-board" aria-label={t.game.board} data-testid="spielfeld">
      <div class="kopf">
        <h3>{view.runde ? t.game.round(view.runde) : t.appName}</h3>
        {view.trumpf && <TrumpIndicator suit={view.trumpf} small />}
      </div>
      {(view.phase === "stiche" || view.stich.length > 0) && (
        <div class="stich" aria-label={t.game.trick}>
          {plays.length === 0 && <span class="leer">{t.game.trick} …</span>}
          {plays.map((play) => (
            <figure key={play.karte} class={showLast && play.sitz === view.letzter_stich!.gewinner ? "gewinner" : ""}>
              <Card code={play.karte} />
              <figcaption>{nameOfSeat(view, play.sitz, meSeat)}</figcaption>
            </figure>
          ))}
          {showLast && (
            <span class="leer">{t.game.lastTrick(nameOfSeat(view, view.letzter_stich!.gewinner, meSeat))}</span>
          )}
        </div>
      )}
      <ul>
        {view.spieler.map((p) => (
          <li
            key={p.id}
            class={[p.sitz === view.am_zug ? "dran" : "", p.aktiv === false ? "raus" : ""].join(" ")}
            data-testid="spieler"
          >
            <span class="name">
              <b>
                {p.sitz === meSeat ? `${p.spitzname} (${t.lobby.you})` : p.spitzname}
                {!p.verbunden && " ⚡"}
              </b>
              <small>{playerNote(p, view)}</small>
            </span>
            <Thermometer points={p.punkte ?? 20} mini />
          </li>
        ))}
      </ul>
    </section>
  );
}
