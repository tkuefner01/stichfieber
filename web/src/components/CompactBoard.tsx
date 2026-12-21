import { parseCard } from "../lib/cards";
import type { Play, PlayerInfo, View } from "../net/protocol";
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
  // The last trick counts only if it belongs to the running round (someone has a trick already).
  const last = view.phase === "stiche" && view.spieler.some((p) => (p.stiche ?? 0) > 0) ? view.letzter_stich : null;
  const showLast = view.stich.length === 0 && last !== null;
  const plays = showLast ? last.karten : view.stich;
  return (
    <section class="sf-board" aria-label={t.game.board} data-testid="spielfeld">
      <div class="kopf">
        <h3>{view.runde ? t.game.round(view.runde) : t.appName}</h3>
        {view.trumpf && <TrumpIndicator suit={view.trumpf} small />}
      </div>
      {(view.phase === "stiche" || view.stich.length > 0) && (
        <div class="stich" aria-label={t.game.trick}>
          {plays.length === 0 && <span class="leer">{t.game.trick} …</span>}
          <TrickCards plays={plays} winner={showLast ? last.gewinner : null} view={view} meSeat={meSeat} />
          {showLast && <span class="leer">{t.game.lastTrick(nameOfSeat(view, last.gewinner, meSeat))}</span>}
        </div>
      )}
      {/* While the next trick is running, the last one stays visible in one line. */}
      {last && !showLast && <LastTrickLine plays={last.karten} winner={last.gewinner} view={view} meSeat={meSeat} />}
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

function TrickCards({ plays, winner, view, meSeat }: { plays: Play[]; winner: number | null; view: View; meSeat: number | null }) {
  return (
    <>
      {plays.map((play) => (
        <figure key={play.karte} class={play.sitz === winner ? "gewinner" : ""}>
          <Card code={play.karte} />
          <figcaption>{nameOfSeat(view, play.sitz, meSeat)}</figcaption>
        </figure>
      ))}
    </>
  );
}

/** One line: "Letzter Stich an Anna: ♦9 ♦A ♠10 ♠A", the winning card highlighted. */
function LastTrickLine({ plays, winner, view, meSeat }: { plays: Play[]; winner: number; view: View; meSeat: number | null }) {
  return (
    <div class="letzter-stich" data-testid="letzter-stich">
      <span class="wer">{t.game.lastTrick(nameOfSeat(view, winner, meSeat))}:</span>
      {plays.map((play) => {
        const card = parseCard(play.karte);
        return (
          <span
            key={play.karte}
            class={`mini-karte ${card.cssClass}${play.sitz === winner ? " sieg" : ""}`}
            title={nameOfSeat(view, play.sitz, meSeat)}
          >
            {card.rank}
            {card.symbol}
          </span>
        );
      })}
    </div>
  );
}
