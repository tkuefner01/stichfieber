import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { absencesOf } from "../lib/absence";
import { parseCard } from "../lib/cards";
import { boxOf, flyCopy, takeBox, type Box } from "../lib/motion";
import { lastTrickOf, useTrickAway } from "../lib/trickAway";
import { motionEnabled, useDesign } from "../settings/settings";
import type { Play, PlayerInfo, View } from "../net/protocol";
import { t } from "../texts";
import { Card, rankLetter } from "./Card";
import { Thermometer } from "./Thermometer";
import { PlayerIcon } from "./StatusIcon";
import { TrumpChip, TrumpWatermark } from "./TrumpIndicator";

interface BoardProps {
  view: View;
  meSeat: number | null;
  showPlayers?: boolean;
}

export function nameOfSeat(
  view: View,
  seat: number | null | undefined,
  meSeat: number | null,
): string {
  if (seat === null || seat === undefined) return "";
  if (seat === meSeat) return t.game.you;
  return view.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?";
}

/** E-40: "Dieter sticht!" / "Dein Stich!" while the finished trick is shown. */
export function trickWinnerText(
  view: View,
  winner: number,
  meSeat: number | null,
): string {
  return winner === meSeat
    ? t.game.trickMine
    : t.game.trickWon(nameOfSeat(view, winner, meSeat));
}

export function lastTrickText(
  view: View,
  winner: number,
  meSeat: number | null,
): string {
  return winner === meSeat
    ? t.game.lastTrickMine
    : t.game.lastTrick(nameOfSeat(view, winner, meSeat));
}

export function playerNote(p: PlayerInfo, view: View): string {
  // E-70: what keeps somebody away comes first, the rest may be cut off.
  const parts: string[] = absencesOf(p).map((kind) => t.game.away[kind]);
  if (p.aktiv !== false && (view.phase === "stiche" || view.phase === "wertung"))
    parts.push(t.game.tricks(p.stiche ?? 0));
  if (p.erster) parts.push(t.game.first);
  if (p.geber) parts.push(t.game.dealer);
  return parts.join(", ");
}

/** A small card-sized box in a player's row of the board, where their cards come from and go to. */
function rowBox(board: HTMLElement | null, seat: number): Box | undefined {
  // My own row is not in the list; my cards come from and go to my name in the header.
  const row =
    board?.querySelector(`li[data-sitz="${seat}"]`) ??
    document.querySelector(`.ich-kopf[data-sitz="${seat}"] .ich-name`);
  if (!row) return undefined;
  const r = boxOf(row);
  const height = Math.min(r.height, 46);
  return {
    left: r.left + 24,
    top: r.top + (r.height - height) / 2,
    width: height * 0.65,
    height,
  };
}

/** Compact game field for phones: trump, current trick, all players with mini thermometer. */
export function CompactBoard({ view, meSeat, showPlayers = true }: BoardProps) {
  const reduced = useDesign().reduced; // E-61: no line about the last trick
  const board = useRef<HTMLElement>(null);
  // Cards that appear after the board is on screen fly in; not on first render or reload.
  const ready = useRef(false);
  useEffect(() => void (ready.current = true), []);
  const last = lastTrickOf(view);
  const lastKey = last ? last.karten.map((p) => p.karte).join(",") : null;
  const away = useTrickAway(
    board,
    view.stich.length === 0 ? lastKey : null,
    last?.gewinner ?? null,
    ready.current,
    rowBox,
    ".stich .sf-card",
    view.phase !== "stiche", // E-58: the final trick of a round stays put
  );
  const showLast = view.stich.length === 0 && last !== null && away !== lastKey;
  const plays = showLast ? last.karten : view.stich;
  const trickShown = view.phase === "stiche" || view.stich.length > 0 || showLast; // E-58
  return (
    <section
      class="sf-board"
      aria-label={t.game.board}
      data-testid="spielfeld"
      ref={board}
    >
      {(view.trumpf || trickShown) && (
        <div class="filz sf-filz">
          {view.trumpf && <TrumpWatermark suit={view.trumpf} />}
          <div class="kopf">
            {view.trumpf && <TrumpChip suit={view.trumpf} rule={view.punkte_regel} ruleMode="tippen" />}
            {/* While the next trick is running, the last one stays visible in this line. */}
            {reduced ? null : last && !showLast ? (
              <LastTrickLine
                plays={last.karten}
                winner={last.gewinner}
                view={view}
                meSeat={meSeat}
              />
            ) : (
              trickShown && plays.length === 0 && <span>{t.game.trick} …</span>
            )}
          </div>
          {trickShown && plays.length > 0 && (
            <div class="stich" aria-label={t.game.trick}>
              <TrickCards
                plays={plays}
                winner={showLast ? last.gewinner : null}
                view={view}
                meSeat={meSeat}
                flyIn={ready.current}
                board={board}
              />
              {showLast && (
                <span class="stich-sieger" data-testid="stich-sieger">
                  {trickWinnerText(view, last.gewinner, meSeat)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {showPlayers && (
        <ul style={{ "--zahl": String(view.spieler.filter((p) => p.sitz !== meSeat).length) } as Record<string, string>}>
          {view.spieler
            .filter((p) => p.sitz !== meSeat)
            .map((p) => (
              <li
                key={p.id}
                data-sitz={p.sitz}
                class={[
                  p.sitz === view.am_zug ? "dran" : "",
                  p.aktiv === false ? "raus" : "",
                ].join(" ")}
                data-testid="spieler"
              >
                <span class="name">
                  <b>{p.spitzname}</b>
                  <PlayerIcon player={p} silent />
                  <small>{playerNote(p, view)}</small>
                </span>
                <Thermometer points={p.punkte ?? 20} mini />
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

interface TrickProps {
  plays: Play[];
  winner: number | null;
  view: View;
  meSeat: number | null;
  flyIn: boolean;
  board: { current: HTMLElement | null };
}

function TrickCards({ plays, winner, view, meSeat, flyIn, board }: TrickProps) {
  return (
    <>
      {plays.map((play) => (
        <TrickCard
          key={play.karte}
          play={play}
          winner={play.sitz === winner}
          name={nameOfSeat(view, play.sitz, meSeat)}
          flyIn={flyIn}
          board={board}
        />
      ))}
    </>
  );
}

/** One card of the trick; a newly played card flies in from my hand or from the player's row. */
function TrickCard({
  play,
  winner,
  name,
  flyIn,
  board,
}: {
  play: Play;
  winner: boolean;
  name: string;
  flyIn: boolean;
  board: { current: HTMLElement | null };
}) {
  const figure = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const own = takeBox(play.karte);
    if (!flyIn) return;
    const card = figure.current?.querySelector<HTMLElement>(".sf-card");
    const from = own ?? rowBox(board.current, play.sitz);
    if (card && from)
      void flyCopy(card, from, boxOf(card), { hideOriginal: true });
    // The player's row is hidden: the card drops onto the felt instead.
    else if (card && motionEnabled())
      card.animate(
        [
          { opacity: 0, transform: "translateY(-14px) scale(1.12)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 260,
          easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
        },
      );
  }, []);
  return (
    <figure ref={figure} class={winner ? "gewinner" : ""}>
      <Card code={play.karte} />
      <figcaption>{name}</figcaption>
    </figure>
  );
}

/** One line: "Letzter Stich an Anna: ♦9 ♦A ♠10 ♠A", the winning card highlighted. */
export function LastTrickLine({
  plays,
  winner,
  view,
  meSeat,
}: {
  plays: Play[];
  winner: number;
  view: View;
  meSeat: number | null;
}) {
  return (
    <div class="letzter-stich" data-testid="letzter-stich">
      <span class="wer">{lastTrickText(view, winner, meSeat)}:</span>
      {plays.map((play) => {
        const card = parseCard(play.karte);
        return (
          <span
            key={play.karte}
            class={`mini-karte ${card.cssClass}${play.sitz === winner ? " sieg" : ""}`}
            title={nameOfSeat(view, play.sitz, meSeat)}
          >
            {rankLetter(card.rank)}
            {card.symbol}
          </span>
        );
      })}
    </div>
  );
}
