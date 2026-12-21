import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { parseCard } from "../lib/cards";
import { boxOf, flyCopy, takeBox, TRICK_AWAY_MS, TRICK_HOLD_MS, type Box } from "../lib/motion";
import { motionEnabled } from "../settings/settings";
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

export function lastTrickText(view: View, winner: number, meSeat: number | null): string {
  return winner === meSeat ? t.game.lastTrickMine : t.game.lastTrick(nameOfSeat(view, winner, meSeat));
}

export function playerNote(p: PlayerInfo, view: View): string {
  const parts: string[] = [];
  if (p.aktiv === false) parts.push(t.game.out);
  else if (view.phase === "stiche" || view.phase === "wertung") parts.push(t.game.tricks(p.stiche ?? 0));
  if (p.erster) parts.push(t.game.first);
  if (p.geber) parts.push(t.game.dealer);
  return parts.join(" · ");
}

/** A small card-sized box in a player's row of the board, where their cards come from and go to. */
function rowBox(board: HTMLElement | null, seat: number): Box | undefined {
  const row = board?.querySelector(`li[data-sitz="${seat}"]`);
  if (!row) return undefined;
  const r = boxOf(row);
  const height = Math.min(r.height, 46);
  return { left: r.left + 24, top: r.top + (r.height - height) / 2, width: height * 0.65, height };
}

/**
 * A finished trick stays for a moment with its winner highlighted, then glides to the
 * winner's row and the board shows the line "Letzter Stich an …" (only with motion on;
 * without motion the trick stays in place until the next card, as before).
 */
function useTrickAway(board: { current: HTMLElement | null }, lastKey: string | null, winner: number | null, live: boolean) {
  const [away, setAway] = useState<string | null>(null);
  useEffect(() => {
    if (!lastKey || winner === null || !live || !motionEnabled()) return;
    let cancelled = false;
    const id = window.setTimeout(() => {
      const el = board.current;
      const target = rowBox(el, winner);
      const cards = [...(el?.querySelectorAll<HTMLElement>(".stich .sf-card") ?? [])];
      const flights = target
        ? cards.map((card, i) => {
            const from = boxOf(card);
            card.style.visibility = "hidden";
            return flyCopy(card, from, target, { ms: TRICK_AWAY_MS, delay: i * 40, fadeOut: true });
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

/** Compact game field for phones: trump, current trick, all players with mini thermometer. */
export function CompactBoard({ view, meSeat }: BoardProps) {
  const board = useRef<HTMLElement>(null);
  // Cards that appear after the board is on screen fly in; not on first render or reload.
  const ready = useRef(false);
  useEffect(() => void (ready.current = true), []);
  // The last trick counts only if it belongs to the running round (someone has a trick already);
  // in "wertung" it is the fifth trick, shown for a moment before the scores (app.tsx).
  const inRound = view.phase === "stiche" || view.phase === "wertung";
  const last = inRound && view.spieler.some((p) => (p.stiche ?? 0) > 0) ? view.letzter_stich : null;
  const lastKey = last ? last.karten.map((p) => p.karte).join(",") : null;
  const away = useTrickAway(board, view.stich.length === 0 ? lastKey : null, last?.gewinner ?? null, ready.current);
  const showLast = view.stich.length === 0 && last !== null && away !== lastKey;
  const plays = showLast ? last.karten : view.stich;
  return (
    <section class="sf-board" aria-label={t.game.board} data-testid="spielfeld" ref={board}>
      <div class="kopf">
        <h3>{view.runde ? t.game.round(view.runde) : t.appName}</h3>
        {view.trumpf && <TrumpIndicator suit={view.trumpf} small />}
      </div>
      {(view.phase === "stiche" || view.stich.length > 0) && (
        <div class="stich" aria-label={t.game.trick}>
          {plays.length === 0 && <span class="leer">{t.game.trick} …</span>}
          <TrickCards
            plays={plays}
            winner={showLast ? last.gewinner : null}
            view={view}
            meSeat={meSeat}
            flyIn={ready.current}
            board={board}
          />
          {showLast && <span class="leer">{lastTrickText(view, last.gewinner, meSeat)}</span>}
        </div>
      )}
      {/* While the next trick is running, the last one stays visible in one line. */}
      {last && !showLast && <LastTrickLine plays={last.karten} winner={last.gewinner} view={view} meSeat={meSeat} />}
      <ul>
        {view.spieler.map((p) => (
          <li
            key={p.id}
            data-sitz={p.sitz}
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
        <TrickCard key={play.karte} play={play} winner={play.sitz === winner} name={nameOfSeat(view, play.sitz, meSeat)} flyIn={flyIn} board={board} />
      ))}
    </>
  );
}

/** One card of the trick; a newly played card flies in from my hand or from the player's row. */
function TrickCard({ play, winner, name, flyIn, board }: { play: Play; winner: boolean; name: string; flyIn: boolean; board: { current: HTMLElement | null } }) {
  const figure = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const own = takeBox(play.karte);
    if (!flyIn) return;
    const card = figure.current?.querySelector<HTMLElement>(".sf-card");
    const from = own ?? rowBox(board.current, play.sitz);
    if (card && from) void flyCopy(card, from, boxOf(card), { hideOriginal: true });
  }, []);
  return (
    <figure ref={figure} class={winner ? "gewinner" : ""}>
      <Card code={play.karte} />
      <figcaption>{name}</figcaption>
    </figure>
  );
}

/** One line: "Letzter Stich an Anna: ♦9 ♦A ♠10 ♠A", the winning card highlighted. */
export function LastTrickLine({ plays, winner, view, meSeat }: { plays: Play[]; winner: number; view: View; meSeat: number | null }) {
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
            {card.rank}
            {card.symbol}
          </span>
        );
      })}
    </div>
  );
}
