// Bars for one counter over time (E-68); plain HTML, the values are also in the table below.
import { useState } from "preact/hooks";
import { t } from "../texts";
import { ticks } from "./data";
import { columnName, number } from "./format";

const N = t.numbers;

export function Bars({ columns, values, metric }: { columns: string[]; values: number[]; metric: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...values);
  const axis = ticks(max);
  const top = axis.at(-1)!;
  const last = columns.length - 1;
  const every = columns.length > 14 ? 7 : 3; // labels count back from today
  const peak = values.lastIndexOf(max);

  function onKeyDown(event: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") setActive(null);
    if (!step) return;
    event.preventDefault();
    setActive((now) => Math.min(last, Math.max(0, (now ?? last) + step)));
  }

  return (
    <div
      class="balken"
      role="group"
      tabIndex={0}
      aria-label={`${metric}. ${N.chartHint}`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive((now) => now ?? last)}
      onBlur={() => setActive(null)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      data-testid="balken"
    >
      <div class="balken-flaeche" style={{ "--n": columns.length }}>
        {axis.map((value) => (
          <div class="linie" key={value} style={{ bottom: `${(100 * value) / top}%` }} aria-hidden="true">
            <span>{number(value)}</span>
          </div>
        ))}
        {values.map((value, i) => (
          <div class="spalte" key={columns[i]} data-aktiv={i === active} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} data-wert={value}>
            {value > 0 && <div class="wert" style={{ height: `${(100 * value) / top}%` }} />}
            {i === peak && value > 0 && active === null && (
              <span class="spitze" style={{ bottom: `${(100 * value) / top}%` }}>
                {number(value)}
              </span>
            )}
            {(last - i) % every === 0 && <span class="datum">{columnName(columns[i]!)}</span>}
          </div>
        ))}
        {max === 0 && <p class="leer">{N.empty}</p>}
        {active !== null && (
          <div class="hinweis" role="status" style={{ "--x": (active + 0.5) / columns.length }} data-testid="hinweis">
            {columnName(columns[active]!, true)}: <strong>{number(values[active]!)}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
