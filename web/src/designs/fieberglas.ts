// Design "Fieberglas & Lampenlicht" (E-49), draft by Gemini: docs/design/fieberglas-gemini.md.
// Its tokens are mapped onto the shared theme tokens; the rest lives in styles/designs/fieberglas.css.

import { rimTable } from "../lib/table";
import type { Theme, ThemeId } from "../settings/themes";
import type { Design } from "./types";

const THEMES: Partial<Record<ThemeId, Theme>> = {
  abendlicht: {
    id: "abendlicht",
    dark: true,
    tokens: {
      bg: "#0F1A22",
      ink: "#EDF3F7",
      "ink-muted": "#9DB1BF",
      surface: "#1A2833",
      "surface-2": "#26394A",
      "surface-ink": "#EDF3F7",
      "surface-muted": "#9DB1BF",
      line: "#3A5060",
      "toast-bg": "#EDF3F7",
      "toast-ink": "#1A2833",
      banner: "#F29E38",
      "banner-ink": "#0F1A22",
      "wordmark-stich": "#E04856",
      "turn-ink": "#F29E38",
      "hot-ink": "#F07A84",
      "cool-ink": "#6DB8DA",
      felt: "#143931",
      "felt-light": "#225B4E",
      "felt-ink": "#EEF6F4",
      "felt-muted": "#BCD0CA",
      shadow: "#040A10",
    },
    extra: {
      accent: "#2EA39B",
      "accent-ink": "#082020",
      "turn-glow": "#F29E38",
      "turn-glow-soft": "rgba(242, 158, 56, 0.34)",
      danger: "#E04856",
      "danger-ink": "#FFFFFF",
      "focus-ring": "#2EA39B",
      scrim: "rgba(4, 10, 16, 0.64)",
      "bg-radial": "radial-gradient(circle at 50% 48%, #162B3C 0%, #0F1A22 75%)",
      "surface-subtle": "rgba(237, 243, 247, 0.08)",
      "felt-border": "rgba(10, 26, 20, 0.65)",
    },
  },
  tageslicht: {
    id: "tageslicht",
    dark: false,
    tokens: {
      bg: "#EFF3F6",
      ink: "#122633",
      "ink-muted": "#4C6270",
      surface: "#FFFFFF",
      "surface-2": "#E6EDF2",
      "surface-ink": "#122633",
      "surface-muted": "#4C6270",
      line: "#C5D0D8",
      "toast-bg": "#122633",
      "toast-ink": "#FFFFFF",
      banner: "#E07A1F",
      "banner-ink": "#122633",
      "wordmark-stich": "#D62839",
      "turn-ink": "#B85D00",
      "hot-ink": "#B82534",
      "cool-ink": "#1D6E96",
      felt: "#1C4F43",
      "felt-light": "#2B705E",
      "felt-ink": "#F2F7F5",
      "felt-muted": "#CFE0DA",
      shadow: "#122633",
    },
    extra: {
      accent: "#0F6E6E",
      "accent-ink": "#FFFFFF",
      "turn-glow": "#E07A1F",
      "turn-glow-soft": "rgba(224, 122, 31, 0.28)",
      danger: "#B82534",
      "danger-ink": "#FFFFFF",
      "focus-ring": "#0F6E6E",
      scrim: "rgba(18, 38, 51, 0.38)",
      "bg-radial": "radial-gradient(circle at 50% 48%, #F8FAFC 0%, #E4E9EF 80%)",
      "surface-subtle": "rgba(18, 38, 51, 0.055)",
      "felt-border": "rgba(18, 48, 37, 0.32)",
    },
  },
};

export const FIEBERGLAS: Design = {
  id: "fieberglas",
  themes: THEMES,
  light: "tageslicht",
  dark: "abendlicht",
  fever: "roehre",
  handScale: 0.54, // 63 × 98 px: five cards side by side on a 360 px phone
  table: rimTable, // E-53: the shared table instead of the draft's TABLET_LAYOUTS
};
