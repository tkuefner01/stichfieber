import { useState } from "preact/hooks";
import { Button } from "../components/Button";
import { Countdown } from "../components/Countdown";
import { PracticeHint } from "../components/PracticeHint";
import { PlayerIcon, StatusIcon } from "../components/StatusIcon";
import { Thermometer } from "../components/Thermometer";
import { TrumpIndicator } from "../components/TrumpIndicator";
import { scoreExplanation } from "../lib/explain";
import { openRules } from "../lib/help";
import type { View } from "../net/protocol";
import { useDesign } from "../settings/settings";
import type { Game } from "../state/useGame";
import { signed, t } from "../texts";
import { deadlineOf } from "./Game";

/** WERTUNG: result of the round; host continues, otherwise automatically after 60 s (E-19). */
export function Scoring({ view, game }: { view: View; game: Game }) {
  const result = view.wertung;
  const reduced = useDesign().reduced; // E-61: name, points of the round, total
  const meSeat = view.ich?.sitz ?? null;
  const deadline = deadlineOf(view, game.receivedAt);
  // E-56: tap a row's points to see how they came about; the table shows them all at once.
  const table = game.role === "tisch";
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (seat: number) => setOpen(open.includes(seat) ? open.filter((s) => s !== seat) : [...open, seat]);
  return (
    <main class="screen wertung" data-phase="wertung" data-version={view.version}>
      <h1 class="titel-2">{t.scoring.title(view.runde ?? 0)}</h1>
      {result && <TrumpIndicator suit={result.trumpf} small />}
      <PracticeHint view={view} />
      {result?.alle_anderen_ausgesetzt && <p class="hinweis">{t.scoring.allOut}</p>}
      <button type="button" class="regel-link wie-gezaehlt" onClick={() => openRules("wertung")} data-testid="wie-gezaehlt">
        {t.help.howCounted}
      </button>
      <table class="sf-tabelle" data-testid="wertung">
        <thead>
          <tr>
            <th>{t.scoring.player}</th>
            {!reduced && <th>{t.scoring.tricks}</th>}
            <th>{t.scoring.delta}</th>
            <th>{t.scoring.total}</th>
          </tr>
        </thead>
        <tbody>
          {view.spieler.map((p) => {
            const row = result?.sitze.find((s) => s.sitz === p.sitz);
            const shown = row !== undefined && (table || open.includes(row.sitz));
            const why = row && result ? scoreExplanation(row, view.punkte_regel, result.trumpf, result.alle_anderen_ausgesetzt) : "";
            return [
              <tr key={p.id} class={p.sitz === meSeat ? "ich" : ""}>
                <td class="name">
                  <span class="wer">
                    <b>{p.spitzname}</b>
                    <PlayerIcon player={p} round={reduced} />
                  </span>
                </td>
                {!reduced && <td>{row?.aktiv ? row.stiche : <StatusIcon kind="ausgesetzt" />}</td>}
                <td class={row && row.punkte < 0 ? "minus" : row && row.punkte > 0 ? "plus" : ""}>
                  {row && !table ? (
                    <button
                      type="button"
                      class="rechenweg-knopf"
                      aria-expanded={shown}
                      aria-controls={`rechenweg-${row.sitz}`}
                      aria-label={t.help.explainFor(p.spitzname, signed(row.punkte))}
                      onClick={() => toggle(row.sitz)}
                      data-testid="rechenweg-knopf"
                    >
                      {signed(row.punkte)}
                    </button>
                  ) : row ? (
                    signed(row.punkte)
                  ) : (
                    ""
                  )}
                </td>
                <td class="stand">
                  <Thermometer points={p.punkte ?? 0} mini={game.role !== "tisch"} compact={game.role === "tisch"} />
                </td>
              </tr>,
              shown && (
                <tr key={`${p.id}-rechenweg`} class="rechenweg" id={`rechenweg-${row.sitz}`} data-testid="rechenweg">
                  <td colSpan={reduced ? 3 : 4}>{why}</td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
      <footer class="fuss">
        {view.gastgeber_aktionen?.weiter ? (
          <Button kind="primaer" onClick={() => game.act("weiter")} testId="weiter">
            {view.uebung ? t.practice.again : t.scoring.next}
            {deadline !== null && <Countdown key={deadline} deadline={deadline} />}
          </Button>
        ) : (
          deadline !== null && (
            <p class="warte">
              {t.scoring.auto} <Countdown key={deadline} deadline={deadline} />
            </p>
          )
        )}
        {view.uebung && (
          <Button onClick={() => game.act("schliessen")} testId="uebung-fertig">
            {t.practice.done}
          </Button>
        )}
      </footer>
    </main>
  );
}
