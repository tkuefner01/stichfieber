import { Button } from "../components/Button";
import { Medal } from "../components/Medal";
import { PracticeHint } from "../components/PracticeHint";
import { PlayerIcon } from "../components/StatusIcon";
import { medalRanks, type Ranked } from "../lib/ranking";
import type { PlayerInfo, View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { points, t } from "../texts";

/** One step of the podium: medal, name, points; the winners also get the snowflake. */
function Step({ entry, slot }: { entry: Ranked<PlayerInfo>; slot: number }) {
  const rank = Math.min(entry.rank, 3) as 1 | 2 | 3;
  return (
    <li class={`stufe rang-${rank}`} data-rang={entry.rank} style={{ "--slot": String(slot) } as Record<string, string>}>
      <Medal rank={rank} />
      <span class="name">
        <b>{entry.player.spitzname}</b>
        <PlayerIcon player={entry.player} round={false} />
      </span>
      <b class="punkte">
        {points(entry.player.punkte ?? 0)}
        {entry.rank === 1 && (entry.player.punkte ?? 0) <= 0 ? " ❄" : ""}
      </b>
      <span class="sockel" aria-hidden="true">
        {entry.rank}
      </span>
    </li>
  );
}

/** ENDE (E-55): podium with medals for the first three ranks, the rest below; host starts anew. */
export function End({ view, game }: { view: View; game: Game }) {
  const meSeat = view.ich?.sitz ?? null;
  const names = view.sieger.map((seat) => view.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?");
  const iWon = meSeat !== null && view.sieger.includes(meSeat);
  const host = view.spieler.find((p) => p.id === view.gastgeber_id)?.spitzname ?? t.lobby.host;
  const ranked = medalRanks(view.spieler, view.sieger);
  const podium = ranked.filter((r) => r.rank <= 3);
  const others = ranked.filter((r) => r.rank > 3);
  // Gold in the middle, silver left, bronze right; shared ranks stand next to each other.
  const order = [...podium.filter((r) => r.rank === 2), ...podium.filter((r) => r.rank === 1), ...podium.filter((r) => r.rank === 3)];
  return (
    <main class="screen ende zentriert" data-phase="ende" data-version={view.version}>
      <div class="schneeflocken" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ "--i": String(i) } as Record<string, string>}>
            ❄
          </span>
        ))}
      </div>
      <h1>{t.end.title}</h1>
      <p class="sieger" data-testid="sieger">
        {iWon ? t.end.you : t.end.winner(names)}
      </p>
      <ol class="podest" data-testid="podest">
        {order.map((entry) => (
          <Step key={entry.player.id} entry={entry} slot={4 - Math.min(entry.rank, 3)} />
        ))}
      </ol>
      {others.length > 0 && (
        <ol class="rangliste" aria-label={t.end.others}>
          {others.map((r) => (
            <li key={r.player.id} data-rang={r.rank}>
              <span>
                <span class="platz-nr">{r.rank}.</span> {r.player.spitzname}
                <PlayerIcon player={r.player} round={false} />
              </span>
              <b>{points(r.player.punkte ?? 0)}</b>
            </li>
          ))}
        </ol>
      )}
      <PracticeHint view={view} />
      <footer class="fuss breit">
        {view.uebung ? (
          <>
            <Button kind="primaer" onClick={() => game.act("neues_spiel")} testId="neues-spiel">
              {t.practice.again}
            </Button>
            <Button onClick={() => game.act("schliessen")} testId="uebung-fertig">
              {t.practice.done}
            </Button>
          </>
        ) : view.gastgeber_aktionen?.neues_spiel ? (
          <Button kind="primaer" onClick={() => game.act("neues_spiel")} testId="neues-spiel">
            {t.end.newGame}
          </Button>
        ) : (
          <p class="warte">{t.end.waitHost(host)}</p>
        )}
        {!view.uebung && (
          <Button kind="leise" onClick={game.leave}>
            {t.end.leave}
          </Button>
        )}
      </footer>
    </main>
  );
}
