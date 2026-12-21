import { Button } from "../components/Button";
import type { View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { points, t } from "../texts/de";

/** ENDE: winners with snowflake; the host may start a new game with the same players. */
export function End({ view, game }: { view: View; game: Game }) {
  const meSeat = view.ich?.sitz ?? null;
  const names = view.sieger.map((seat) => view.spieler.find((p) => p.sitz === seat)?.spitzname ?? "?");
  const iWon = meSeat !== null && view.sieger.includes(meSeat);
  const host = view.spieler.find((p) => p.id === view.gastgeber_id)?.spitzname ?? t.lobby.host;
  const ranking = [...view.spieler].sort((a, b) => (a.punkte ?? 0) - (b.punkte ?? 0));
  return (
    <main class="screen ende zentriert" data-phase="ende" data-version={view.version}>
      <div class="schneeflocke" aria-hidden="true">
        ❄
      </div>
      <h1>{t.end.title}</h1>
      <p class="sieger" data-testid="sieger">
        {iWon ? t.end.you : t.end.winner(names.join(" und "))}
      </p>
      <ol class="rangliste">
        {ranking.map((p) => (
          <li key={p.id}>
            <span>{p.spitzname}</span>
            <b>{points(p.punkte ?? 0)}</b>
          </li>
        ))}
      </ol>
      <footer class="fuss breit">
        {view.gastgeber_aktionen?.neues_spiel ? (
          <Button kind="primaer" onClick={() => game.act("neues_spiel")} testId="neues-spiel">
            {t.end.newGame}
          </Button>
        ) : (
          <p class="warte">{t.end.waitHost(host)}</p>
        )}
        <Button kind="leise" onClick={game.leave}>
          {t.end.leave}
        </Button>
      </footer>
    </main>
  );
}
