import { Card } from "../components/Card";
import { lastTrickText, LastTrickLine, playerNote } from "../components/CompactBoard";
import { Countdown } from "../components/Countdown";
import { QrCode } from "../components/QrCode";
import { Thermometer } from "../components/Thermometer";
import { TrumpIndicator } from "../components/TrumpIndicator";
import { seatPosition, trickOffset } from "../lib/table";
import type { Play, PlayerInfo, View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { t } from "../texts/de";
import { deadlineOf, statusText } from "./Game";
import { joinLink } from "./Lobby";

const pct = (p: { x: number; y: number }) => ({ left: `${p.x}%`, top: `${p.y}%` });

/** The tablet during a round (E-32): seats around an oval table, the trick in the middle. */
export function TableGame({ view, game }: { view: View; game: Game }) {
  const count = view.spieler.length;
  const deadline = deadlineOf(view, game.receivedAt);
  const inRound = view.phase === "stiche" || view.phase === "wertung";
  const last = inRound && view.spieler.some((p) => (p.stiche ?? 0) > 0) ? view.letzter_stich : null;
  const showLast = view.stich.length === 0 && last !== null;
  const plays = showLast ? last.karten : view.stich;
  const status = statusText(view, null);
  // Seats are numbered in play order; the list index is the seat number.
  const indexOf = (seat: number) => view.spieler.findIndex((p) => p.sitz === seat);

  return (
    <main class="screen tisch" data-phase={view.phase} data-am-zug="nein" data-version={view.version}>
      <header class="tisch-kopf">
        <div class="links">
          <h2>{view.runde ? t.table.round(view.runde) : t.appName}</h2>
          {view.trumpf && <TrumpIndicator suit={view.trumpf} rule={view.punkte_regel} />}
        </div>
        <div class="mitte">
          <div class="status" data-testid="status" aria-live="polite">
            <span>{status}</span>
            {deadline !== null && view.am_zug !== null && <Countdown key={deadline} deadline={deadline} />}
          </div>
          {showLast && <p class="letzter">{lastTrickText(view, last.gewinner, null)}</p>}
          {last && !showLast && <LastTrickLine plays={last.karten} winner={last.gewinner} view={view} meSeat={null} />}
        </div>
        <div class="nachzuegler">
          <QrCode text={joinLink(view.raum)} label={t.table.scan} />
          <span class="code">{view.raum}</span>
        </div>
      </header>

      <section class="tischflaeche" data-testid="tisch">
        <div class="oval">
          {plays.length === 0 && view.phase === "stiche" && <span class="leer">{t.table.trickEmpty}</span>}
          {plays.map((play) => (
            <TrickCard key={play.karte} play={play} winner={showLast && play.sitz === last.gewinner} pos={trickOffset(indexOf(play.sitz), count)} />
          ))}
        </div>
        {view.spieler.map((p, i) => (
          <Seat key={p.id} player={p} view={view} style={pct(seatPosition(i, count))} />
        ))}
      </section>
    </main>
  );
}

function TrickCard({ play, winner, pos }: { play: Play; winner: boolean; pos: { x: number; y: number } }) {
  return (
    <figure class={winner ? "stichkarte gewinner" : "stichkarte"} style={pct(pos)} data-sitz-karte={play.sitz}>
      <Card code={play.karte} scale={0.62} />
    </figure>
  );
}

function Seat({ player, view, style }: { player: PlayerInfo; view: View; style: Record<string, string> }) {
  const classes = ["platz", player.sitz === view.am_zug ? "dran" : "", player.aktiv === false ? "raus" : ""];
  return (
    <div class={classes.join(" ")} style={style} data-sitz={player.sitz} data-testid="platz">
      <div class="name">
        <b>{player.spitzname}</b>
        {!player.verbunden && <span class="offline">⚡ {t.table.offline}</span>}
      </div>
      <small>{playerNote(player, view)}</small>
      <Thermometer points={player.punkte ?? 20} compact />
    </div>
  );
}
