import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { Card } from "../components/Card";
import { LastTrickLine, playerNote, trickWinnerText } from "../components/CompactBoard";
import { Countdown } from "../components/Countdown";
import { QrCode } from "../components/QrCode";
import { PlayerIcon } from "../components/StatusIcon";
import { Thermometer } from "../components/Thermometer";
import { TurnTable } from "../components/TurnTable";
import { TrumpChip, TrumpWatermark } from "../components/TrumpIndicator";
import { boxOf, flyCopy, type Box } from "../lib/motion";
import { crowded, useTableTurn } from "../lib/places";
import { rimTable, type Point } from "../lib/table";
import { lastTrickOf, useTrickAway } from "../lib/trickAway";
import type { Play, PlayerInfo, View } from "../net/protocol";
import { useDesign } from "../settings/settings";
import type { Game } from "../state/useGame";
import { t } from "../texts";
import { deadlineOf, statusParts, TurnStatus } from "./Game";
import { joinLink } from "./Lobby";
import { PlainTable } from "./PlainTable";

const pct = (p: { x: number; y: number }) => ({ left: `${p.x}%`, top: `${p.y}%` });

/** A card-sized box in the middle of a seat: where its cards come from and tricks go to. */
function seatBox(area: HTMLElement | null, seat: number): Box | undefined {
  const el = area?.querySelector(`.platz[data-sitz="${seat}"]`);
  if (!el) return undefined;
  const r = boxOf(el);
  const height = Math.min(r.height * 0.9, 110);
  const width = height * 0.65;
  return { left: r.left + (r.width - width) / 2, top: r.top + (r.height - height) / 2, width, height };
}

/** The tablet during a round: the round table, or plain columns in a reduced design (E-63). */
export function TableGame(props: { view: View; game: Game }) {
  return useDesign().reduced ? <PlainTable {...props} /> : <RoundTable {...props} />;
}

/** E-32: seats around an oval table, the trick in the middle. */
function RoundTable({ view, game }: { view: View; game: Game }) {
  const [turn, turnTable] = useTableTurn();
  const chosen = view.spieler.map((p) => p.platz);
  const places = (useDesign().table ?? rimTable)(chosen, turn); // E-49: each design has its own table geometry
  const deadline = deadlineOf(view, game.receivedAt);
  const area = useRef<HTMLElement>(null);
  // Cards that appear after the table is on screen fly in; not on first render or reload.
  const ready = useRef(false);
  useEffect(() => void (ready.current = true), []);
  const last = lastTrickOf(view);
  const lastKey = last ? last.karten.map((p) => p.karte).join(",") : null;
  const away = useTrickAway(
    area,
    view.stich.length === 0 ? lastKey : null,
    last?.gewinner ?? null,
    ready.current,
    seatBox,
    ".oval .sf-card",
    view.phase !== "stiche", // E-58: the final trick of a round stays put
  );
  const showLast = view.stich.length === 0 && last !== null && away !== lastKey;
  const plays = showLast ? last.karten : view.stich;
  const status = statusParts(view, null);
  // Seats are numbered in play order; the list index is the seat number.
  const indexOf = (seat: number) => view.spieler.findIndex((p) => p.sitz === seat);

  return (
    <main class="screen tisch" data-phase={view.phase} data-am-zug="nein" data-version={view.version}>
      <header class="tisch-kopf">
        <div class="links">
          <h1>{view.runde ? t.table.round(view.runde) : t.appName}</h1>
          {view.trumpf && <TrumpChip suit={view.trumpf} rule={view.punkte_regel} ruleMode="unter" />}
        </div>
        <div class="mitte">
          <div class="status" data-testid="status" aria-live="polite">
            <TurnStatus parts={status} />
            {deadline !== null && view.am_zug !== null && <Countdown key={deadline} deadline={deadline} />}
          </div>
          {last && !showLast && <LastTrickLine plays={last.karten} winner={last.gewinner} view={view} meSeat={null} />}
        </div>
        <div class="nachzuegler">
          <QrCode text={joinLink(view.raum)} label={t.table.scan} />
          <span class="code">{view.raum}</span>
        </div>
      </header>

      <section class={crowded(chosen) ? "tischflaeche eng" : "tischflaeche"} data-testid="tisch" ref={area}>
        <div class="oval">
          {view.trumpf && <TrumpWatermark suit={view.trumpf} />}
          {plays.length === 0 && view.phase === "stiche" && <span class="leer">{t.table.trickEmpty}</span>}
          {showLast && (
            <span class="stich-sieger" data-testid="stich-sieger">
              {trickWinnerText(view, last.gewinner, null)}
            </span>
          )}
          {plays.map((play) => (
            <TrickCard
              key={play.karte}
              play={play}
              winner={showLast && play.sitz === last.gewinner}
              pos={places[indexOf(play.sitz)]?.card ?? { x: 50, y: 50 }}
              flyIn={ready.current}
              area={area}
            />
          ))}
        </div>
        {view.spieler.map((p, i) => (
          <Seat key={p.id} player={p} view={view} style={pct(places[i]?.seat ?? { x: 50, y: 50 })} />
        ))}
        <TurnTable onTurn={turnTable} />
      </section>
    </main>
  );
}

interface TrickCardProps {
  play: Play;
  winner: boolean;
  pos: Point & { rot?: number };
  flyIn: boolean;
  area: { current: HTMLElement | null };
}

/** A card of the trick; a newly played card flies in from its player's seat. */
function TrickCard({ play, winner, pos, flyIn, area }: TrickCardProps) {
  const figure = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!flyIn) return;
    const card = figure.current?.querySelector<HTMLElement>(".sf-card");
    const from = seatBox(area.current, play.sitz);
    if (card && from) void flyCopy(card, from, boxOf(card), { hideOriginal: true, ms: 420 });
  }, []);
  return (
    <figure ref={figure} class={winner ? "stichkarte gewinner" : "stichkarte"} style={{ ...pct(pos), ...(pos.rot !== undefined ? { "--rot": `${pos.rot}deg` } : {}) }} data-sitz-karte={play.sitz}>
      <Card code={play.karte} />
    </figure>
  );
}

function Seat({ player, view, style }: { player: PlayerInfo; view: View; style: Record<string, string> }) {
  const classes = ["platz", player.sitz === view.am_zug ? "dran" : "", player.aktiv === false ? "raus" : ""];
  return (
    <div class={classes.join(" ")} style={style} data-sitz={player.sitz} data-testid="platz">
      <div class="name">
        <b>{player.spitzname}</b>
      </div>
      <small>
        <PlayerIcon player={player} silent />
        {playerNote(player, view)}
      </small>
      <Thermometer points={player.punkte ?? 20} compact />
    </div>
  );
}
