import { Button } from "../components/Button";
import { Countdown } from "../components/Countdown";
import { Thermometer } from "../components/Thermometer";
import { TrumpIndicator } from "../components/TrumpIndicator";
import type { View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { signed, t } from "../texts/de";
import { deadlineOf } from "./Game";

/** WERTUNG: result of the round; host continues, otherwise automatically after 60 s (E-19). */
export function Scoring({ view, game }: { view: View; game: Game }) {
  const result = view.wertung;
  const meSeat = view.ich?.sitz ?? null;
  const deadline = deadlineOf(view, game.receivedAt);
  return (
    <main class="screen wertung" data-phase="wertung" data-version={view.version}>
      <h2>{t.scoring.title(view.runde ?? 0)}</h2>
      {result && <TrumpIndicator suit={result.trumpf} small />}
      {result?.alle_anderen_ausgesetzt && <p class="hinweis">{t.scoring.allOut}</p>}
      <table class="sf-tabelle" data-testid="wertung">
        <thead>
          <tr>
            <th>{t.scoring.player}</th>
            <th>{t.scoring.tricks}</th>
            <th>{t.scoring.delta}</th>
            <th>{t.scoring.total}</th>
          </tr>
        </thead>
        <tbody>
          {view.spieler.map((p) => {
            const row = result?.sitze.find((s) => s.sitz === p.sitz);
            return (
              <tr key={p.id} class={p.sitz === meSeat ? "ich" : ""}>
                <td class="name">
                  {p.spitzname}
                  {(p.computer || p.vertreten) && <small> {p.computer ? t.game.computer : t.game.standingIn}</small>}
                </td>
                <td>{row?.aktiv ? row.stiche : <span class="klein">{t.scoring.sat}</span>}</td>
                <td class={row && row.punkte < 0 ? "minus" : row && row.punkte > 0 ? "plus" : ""}>
                  {row ? signed(row.punkte) : ""}
                </td>
                <td class="stand">
                  <Thermometer points={p.punkte ?? 0} mini={game.role !== "tisch"} compact={game.role === "tisch"} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <footer class="fuss">
        {view.gastgeber_aktionen?.weiter ? (
          <Button kind="primaer" onClick={() => game.act("weiter")} testId="weiter">
            {t.scoring.next}
            {deadline !== null && <Countdown key={deadline} deadline={deadline} />}
          </Button>
        ) : (
          deadline !== null && (
            <p class="warte">
              {t.scoring.auto} <Countdown key={deadline} deadline={deadline} />
            </p>
          )
        )}
      </footer>
    </main>
  );
}
