import { isOverheated, segments } from "../lib/fever";
import { points as formatPoints, t } from "../texts/de";

interface ThermometerProps {
  points: number;
  mini?: boolean;
  compact?: boolean; // smaller own thermometer in the game screen
  showNumber?: boolean;
}

const LABELS = new Set([20, 15, 9, 3, 1]);

/** Fieberthermometer: 20 .. 1 plus the goal 0; E-23 for more than 20 points. */
export function Thermometer({ points, mini = false, compact = false, showNumber = true }: ThermometerProps) {
  const scale = mini ? 0.45 : compact ? 0.7 : 1;
  const hot = isOverheated(points);
  return (
    <div class={mini ? "sf-fieber mini" : "sf-fieber"}>
      <div
        class={mini ? "sf-thermo mini" : "sf-thermo"}
        role="img"
        aria-label={t.thermo.label(points)}
        style={{ "--k": String(scale) } as Record<string, string>}
      >
        {segments(points).map((s) => (
          <div
            key={s.value}
            class={`seg z-${s.level}${s.on ? " an" : ""}${s.current ? " aktuell" : ""}`}
            style={{ height: `${Math.round(s.height * scale)}px` }}
          >
            {!mini && LABELS.has(s.value) ? <span class="zahl">{s.value}</span> : ""}
          </div>
        ))}
        <div
          class={`seg ziel${points <= 0 ? " an aktuell" : ""}`}
          style={{ height: `${Math.round(34 * scale)}px` }}
          aria-label={t.thermo.goal}
        >
          ❄
        </div>
      </div>
      {showNumber && (
        <div class="stand" data-testid="punkte">
          {formatPoints(points)}
        </div>
      )}
      {hot && !mini && <span class="sf-heiss">{t.thermo.overheated}</span>}
    </div>
  );
}
