// Data of the page /zahlen (E-68): loading and arithmetic, without any display.

export interface NumbersData {
  spalten: string[]; // days "2026-12-26" or weeks "2026-W52", oldest first
  werte: Record<string, number[]>;
  spitznamen?: [string, number][]; // games in the last 30 days, most first (E-73)
}

export type Period = "tage" | "wochen";
export type Metric = "partien" | "runden" | "raeume" | "aufrufe";
export type Problem = "falsch" | "gesperrt" | "nicht_lesbar";
export type Loaded = { ok: true; data: NumbersData } | { ok: false; code: Problem };

export const METRICS: Metric[] = ["partien", "runden", "raeume", "aufrufe"];

const QUERY: Record<Period, string> = { tage: "tage=30", wochen: "wochen=12" };

export async function loadNumbers(password: string, period: Period, get: typeof fetch = fetch): Promise<Loaded> {
  try {
    const response = await get(`/api/zahlen?${QUERY[period]}`, {
      headers: { "X-Zahlen-Passwort": encodeURIComponent(password) }, // headers carry only ASCII
      cache: "no-store",
    });
    if (response.ok) return { ok: true, data: (await response.json()) as NumbersData };
    if (response.status === 401) return { ok: false, code: "falsch" };
    if (response.status === 429) return { ok: false, code: "gesperrt" };
  } catch {
    // offline or server unreachable
  }
  return { ok: false, code: "nicht_lesbar" };
}

/** One value per column; views are the sum over all pages. */
export function series(data: NumbersData, metric: Metric): number[] {
  const names = {
    partien: ["partie_gestartet"],
    runden: ["runde_gespielt"],
    raeume: ["raum_erstellt"],
    aufrufe: Object.keys(data.werte).filter((name) => name.startsWith("aufruf_")),
  }[metric];
  return data.spalten.map((_, i) => names.reduce((sum, name) => sum + (data.werte[name]?.[i] ?? 0), 0));
}

export const total = (values: number[]): number => values.reduce((a, b) => a + b, 0);

/** Round axis values from 0 to at least `max`, whole numbers only, at most five. */
export function ticks(max: number): number[] {
  let step = 1;
  for (let power = 1; Math.ceil(max / step) > 4; power *= 10) {
    step = [1, 2, 5, 10].map((f) => f * power).find((s) => Math.ceil(max / s) <= 4) ?? 10 * power;
  }
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Counters that break down the one above them; shown indented. */
export const isDetail = (name: string): boolean => /^(partie_spieler_|partie_mit_|dauer_|runde_herz$)/.test(name);
