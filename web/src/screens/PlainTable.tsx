import { absencesOf } from "../lib/absence";
import { Card } from "../components/Card";
import { trickWinnerText } from "../components/CompactBoard";
import { Countdown } from "../components/Countdown";
import { QrCode } from "../components/QrCode";
import { PlayerIcon } from "../components/StatusIcon";
import { Thermometer } from "../components/Thermometer";
import { TrumpChip } from "../components/TrumpIndicator";
import { lastTrickOf } from "../lib/trickAway";
import type { View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { t } from "../texts";
import { deadlineOf, statusParts, TurnStatus } from "./Game";
import { joinLink } from "./Lobby";

/**
 * The tablet in a reduced design (E-63): one column per player in seating order, name and points
 * on top, the played card below. Every part has its own place, so nothing covers anything else
 * and nothing jumps when a card is played or a trick is won.
 */
export function PlainTable({ view, game }: { view: View; game: Game }) {
  const deadline = deadlineOf(view, game.receivedAt);
  const last = lastTrickOf(view);
  // Without motion the finished trick stays until the next card is played.
  const done = view.stich.length === 0 ? last : null;
  const plays = done ? done.karten : view.stich;
  return (
    <main class="screen spalten-tisch" data-phase={view.phase} data-am-zug="nein" data-version={view.version} data-spieler={view.spieler.length}>
      <header class="spalten-kopf">
        <div class="trumpf-platz">{view.trumpf && <TrumpChip suit={view.trumpf} rule={view.punkte_regel} ruleMode="unter" />}</div>
        <div class="status" data-testid="status" aria-live="polite">
          <TurnStatus parts={statusParts(view, null, true)} />
          {deadline !== null && view.am_zug !== null && <Countdown key={deadline} deadline={deadline} />}
        </div>
      </header>

      <section class="spalten" data-testid="tisch">
        {view.spieler.map((p) => {
          const away = absencesOf(p).map((kind) => t.game.away[kind]);
          const play = plays.find((c) => c.sitz === p.sitz);
          const classes = ["spalte", p.sitz === view.am_zug ? "dran" : "", p.aktiv === false ? "raus" : "", done?.gewinner === p.sitz ? "gewinner" : ""];
          return (
            <div key={p.id} class={classes.filter(Boolean).join(" ")} data-sitz={p.sitz} data-testid="platz">
              <div class="schild">
                <div class="name">
                  <b>{p.spitzname}</b>
                </div>
                <Thermometer points={p.punkte ?? 20} />
                <small>
                  <PlayerIcon player={p} silent />
                  {away.length > 0 ? away.join(", ") : view.phase === "stiche" ? t.game.tricks(p.stiche ?? 0) : ""}
                </small>
              </div>
              <div class="kartenplatz">{play && <Card code={play.karte} />}</div>
            </div>
          );
        })}
      </section>

      <footer class="spalten-fuss">
        <h1 class="runde">{view.runde ? t.table.round(view.runde) : ""}</h1>
        <span class="ansage">{done && <b data-testid="stich-sieger">{trickWinnerText(view, done.gewinner, null)}</b>}</span>
        <span class="nachzuegler">
          <span class="code">{view.raum}</span>
          <QrCode text={joinLink(view.raum)} label={t.table.scan} />
        </span>
      </footer>
    </main>
  );
}
