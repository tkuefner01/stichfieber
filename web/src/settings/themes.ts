// Themes (E-30): only page, surfaces, felt, text and shadows change. Cards, fever scale and the
// trump indicator keep the colours of their design in every theme. Each design (E-49, src/designs/)
// brings its own themes.

export type ThemeId =
  | "creme"
  | "dunkel"
  | "filztisch"
  | "nacht"
  | "abendlicht"
  | "tageslicht"
  | "nachtrunde"
  | "morgen"
  | "blaustunde"
  | "weinrot"
  | "hell"
  | "kontrast";

export interface Theme {
  id: ThemeId;
  dark: boolean;
  tokens: {
    bg: string; // page background
    ink: string; // text on the page
    "ink-muted": string;
    surface: string; // panels, buttons, inputs, tables
    "surface-2": string; // highlight inside a surface (my row, whose turn)
    "surface-ink": string;
    "surface-muted": string;
    line: string; // outlines of surfaces
    "toast-bg": string;
    "toast-ink": string;
    banner: string;
    "banner-ink": string;
    "wordmark-stich": string;
    "turn-ink": string; // "Du bist dran!" on the page
    "hot-ink": string; // plus points on surfaces
    "cool-ink": string; // minus points (fewer points = cooler)
    felt: string; // the card table (E-37)
    "felt-light": string; // centre of the light cone on the felt
    "felt-ink": string; // text on the felt
    "felt-muted": string;
    shadow: string; // tint of all shadows (E-36)
  };
  /** Further custom properties of a design (e.g. accent, danger); removed again when switching. */
  extra?: Record<string, string>;
}

/** Text/background pairs that must reach WCAG AA (4.5:1). */
export const TEXT_PAIRS: [keyof Theme["tokens"], keyof Theme["tokens"]][] = [
  ["ink", "bg"],
  ["ink-muted", "bg"],
  ["surface-ink", "surface"],
  ["surface-muted", "surface"],
  ["surface-ink", "surface-2"],
  ["surface-muted", "surface-2"],
  ["toast-ink", "toast-bg"],
  ["banner-ink", "banner"],
  ["felt-ink", "felt"],
  ["felt-ink", "felt-light"],
  ["felt-muted", "felt"],
];

/** Accent text (large or bold): "Du bist dran!" on the page, points in tables. */
export const ACCENT_PAIRS: [keyof Theme["tokens"], keyof Theme["tokens"]][] = [
  ["turn-ink", "bg"],
  ["hot-ink", "surface"],
  ["hot-ink", "surface-2"],
  ["cool-ink", "surface"],
];

function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
