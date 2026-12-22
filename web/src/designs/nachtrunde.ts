// Design "Nachtrunde" (E-54), draft by ChatGPT: docs/design/nachtrunde-chatgpt.md.
// Its tokens (bg, panel, ink, muted, felt, light, gold, danger, …) are mapped onto the shared theme
// tokens; values the draft leaves open (surface-2, line, toast, …) are derived. The rest lives in
// styles/designs/nachtrunde.css. The table follows E-53 instead of the draft's seats.ts.

import { rimTable } from "../lib/table";
import type { Theme, ThemeId } from "../settings/themes";
import type { Design } from "./types";

interface Palette {
  bg: string;
  panel: string;
  panel2: string; // derived: highlight inside a panel
  ink: string;
  muted: string;
  felt: string;
  light: string;
  gold: string;
  danger: string;
  line: string; // derived
}

const ON_GOLD = "#152943";

function darkTheme(id: ThemeId, p: Palette): Theme {
  return {
    id,
    dark: true,
    tokens: {
      bg: p.bg,
      ink: p.ink,
      "ink-muted": p.muted,
      surface: p.panel,
      "surface-2": p.panel2,
      "surface-ink": p.ink,
      "surface-muted": p.muted,
      line: p.line,
      "toast-bg": p.ink,
      "toast-ink": ON_GOLD,
      banner: p.gold,
      "banner-ink": ON_GOLD,
      "wordmark-stich": p.gold,
      "turn-ink": p.gold,
      "hot-ink": p.danger,
      "cool-ink": "#8fd6db",
      felt: p.felt,
      "felt-light": p.light,
      "felt-ink": "#FFFFFF",
      "felt-muted": "#D6E6EE",
      shadow: "#03102A",
    },
    extra: extra(p, "rgba(3, 16, 34, 0.66)"),
  };
}

function extra(p: Palette, scrim: string): Record<string, string> {
  return {
    accent: p.gold,
    "accent-ink": ON_GOLD,
    gold: p.gold,
    "on-gold": ON_GOLD,
    "turn-glow": p.gold,
    "turn-glow-soft": `color-mix(in srgb, ${p.gold} 34%, transparent)`,
    danger: p.danger,
    "danger-ink": ON_GOLD,
    "focus-ring": "#FFFFFF",
    scrim,
    "bg-radial": `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${p.panel} 55%, ${p.bg}) 0%, ${p.bg} 75%)`,
    "surface-subtle": `color-mix(in srgb, ${p.ink} 8%, transparent)`,
    "felt-border": `color-mix(in srgb, ${p.felt} 55%, #000)`,
  };
}

const NACHT: Palette = {
  bg: "#142339",
  panel: "#203550",
  panel2: "#2B4566",
  ink: "#F2F6FF",
  muted: "#B6C7DE",
  felt: "#16574F",
  light: "#277266",
  gold: "#FFC85B",
  danger: "#FFB5C3",
  line: "#3D5675",
};

const THEMES: Partial<Record<ThemeId, Theme>> = {
  nachtrunde: darkTheme("nachtrunde", NACHT),
  morgen: {
    id: "morgen",
    dark: false,
    tokens: {
      bg: "#EEF3FA",
      ink: "#152943",
      "ink-muted": "#405672",
      surface: "#DCE7F3",
      "surface-2": "#C9D9EC",
      "surface-ink": "#152943",
      "surface-muted": "#3A506B",
      line: "#A9BCD3",
      "toast-bg": "#152943",
      "toast-ink": "#F2F6FF",
      banner: "#FFC85B",
      "banner-ink": ON_GOLD,
      "wordmark-stich": "#97233F",
      "turn-ink": "#8A5300",
      "hot-ink": "#97233F",
      "cool-ink": "#1D5F7A",
      felt: "#16574F",
      "felt-light": "#277266",
      "felt-ink": "#FFFFFF",
      "felt-muted": "#D6E6EE",
      shadow: "#152943",
    },
    extra: { ...extra({ ...NACHT, bg: "#EEF3FA", panel: "#DCE7F3", ink: "#152943", danger: "#97233F" }, "rgba(21, 41, 67, 0.4)"), "danger-ink": "#FFFFFF", "focus-ring": "#152943" },
  },
  blaustunde: darkTheme("blaustunde", {
    ...NACHT,
    bg: "#17213E",
    panel: "#29385D",
    panel2: "#35476F",
    felt: "#253E77",
    light: "#365592",
    gold: "#FFDA8B",
    line: "#4A5C85",
  }),
  weinrot: darkTheme("weinrot", {
    ...NACHT,
    bg: "#301E31",
    panel: "#493048",
    panel2: "#5A3D59",
    felt: "#63283F",
    light: "#843249",
    gold: "#FFCF80",
    line: "#6E4C6C",
  }),
};

export const NACHTRUNDE: Design = {
  id: "nachtrunde",
  themes: THEMES,
  light: "morgen",
  dark: "nachtrunde",
  fever: "skala",
  handScale: 0.53, // 62 × 96 px: five cards side by side on a 360 px phone
  table: rimTable, // E-53
};
