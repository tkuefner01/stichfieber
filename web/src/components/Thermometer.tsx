import { barFill, feverTier, isOverheated, scalePosition, segments, tubePosition } from "../lib/fever";
import { useDesign } from "../settings/settings";
import { points as formatPoints, t } from "../texts";

interface ThermometerProps {
  points: number;
  mini?: boolean;
  compact?: boolean; // smaller own thermometer in the game screen
  showNumber?: boolean;
}

const LABELS = new Set([20, 15, 9, 3, 1]);

/** Fieberthermometer: 20 .. 1 plus the goal 0; E-23 for more than 20 points. Design variants: E-49. */
export function Thermometer(props: ThermometerProps) {
  const fever = useDesign().fever;
  if (fever === "zahl") return <PlainNumber {...props} />;
  return fever === "segmente" ? <Segments {...props} /> : <FeverGlass {...props} scale={fever === "skala"} />;
}

/** E-61: no scale, just the points. */
function PlainNumber({ points }: ThermometerProps) {
  return (
    <div class="sf-fieber zahl" role="img" aria-label={t.thermo.label(points)}>
      <span class="stand" data-testid="punkte">
        {formatPoints(points)}
      </span>
    </div>
  );
}

function Segments({ points, mini = false, compact = false, showNumber = true }: ThermometerProps) {
  const scale = mini ? 0.45 : compact ? 0.6 : 1;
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

/** Fieberglas: a score chip; with a thin tube (own score) or a bar (tablet seat) unless mini.
 *  Nachtrunde (scale): the same parts, the crystal on the left and the marker moving right. */
function FeverGlass({ points, mini = false, showNumber = true, scale = false }: ThermometerProps & { scale?: boolean }) {
  const tier = feverTier(points);
  const chip = (
    <span class="fg-chip" data-stufe={tier} data-testid="punkte">
      {formatPoints(points)}
      {points <= 0 ? " ❄" : ""}
    </span>
  );
  if (mini) {
    return (
      <div class={scale ? "sf-fieber mini fg skala" : "sf-fieber mini fg"} role="img" aria-label={t.thermo.label(points)}>
        {chip}
      </div>
    );
  }
  const pos = scale ? scalePosition(points) : tubePosition(points);
  const style = { "--pos": `${pos}%`, "--fill": `${barFill(points)}%` } as Record<string, string>;
  return (
    <div class={scale ? "sf-fieber fg skala" : "sf-fieber fg"} data-stufe={tier}>
      <div class="fg-roehre" role="img" aria-label={t.thermo.label(points)} style={style}>
        <span class="fuellung" />
        <span class="marke" />
        <span class="eis" aria-hidden="true">
          ❄
        </span>
      </div>
      {showNumber && chip}
      {isOverheated(points) && <span class="sf-heiss">{t.thermo.overheated}</span>}
    </div>
  );
}
