// Design "Klar" (E-61): large and plain, for people who find the other designs too small or too busy.
// `reduced` hides what is not needed to play; sizes and spacing live in styles/designs/klar.css.

import { rimTable } from "../lib/table";
import type { Theme, ThemeId } from "../settings/themes";
import type { Design } from "./types";

const THEMES: Partial<Record<ThemeId, Theme>> = {
  hell: {
    id: "hell",
    dark: false,
    tokens: {
      bg: "#FFFFFF",
      ink: "#111111",
      "ink-muted": "#3A3A3A",
      surface: "#F1F1EC",
      "surface-2": "#EAEFF7",
      "surface-ink": "#111111",
      "surface-muted": "#3A3A3A",
      line: "#111111",
      "toast-bg": "#111111",
      "toast-ink": "#FFFFFF",
      banner: "#FFD75E",
      "banner-ink": "#111111",
      "wordmark-stich": "#A30D1C",
      "turn-ink": "#0B4A8F",
      "hot-ink": "#930B18",
      "cool-ink": "#0B4A8F",
      felt: "#E4EDE6",
      "felt-light": "#E4EDE6",
      "felt-ink": "#111111",
      "felt-muted": "#2F3A33",
      shadow: "#111111",
    },
    extra: { accent: "#0B4A8F", "accent-ink": "#FFFFFF" },
  },
  kontrast: {
    id: "kontrast",
    dark: true,
    tokens: {
      bg: "#000000",
      ink: "#FFFFFF",
      "ink-muted": "#DADADA",
      surface: "#1E1E1E",
      "surface-2": "#333333",
      "surface-ink": "#FFFFFF",
      "surface-muted": "#DADADA",
      line: "#FFFFFF",
      "toast-bg": "#FFFFFF",
      "toast-ink": "#000000",
      banner: "#FFD75E",
      "banner-ink": "#000000",
      "wordmark-stich": "#FFD75E",
      "turn-ink": "#FFD75E",
      "hot-ink": "#FFB3A8",
      "cool-ink": "#9AD4FF",
      felt: "#14281C",
      "felt-light": "#14281C",
      "felt-ink": "#FFFFFF",
      "felt-muted": "#DDE8E0",
      shadow: "#000000",
    },
    extra: { accent: "#FFD75E", "accent-ink": "#000000" },
  },
};

export const KLAR: Design = {
  id: "klar",
  themes: THEMES,
  light: "hell",
  dark: "kontrast",
  fever: "zahl",
  handScale: 1, // 25 % larger than the default design
  reduced: true,
  table: rimTable, // E-53
};
