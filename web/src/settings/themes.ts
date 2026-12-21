// Themes (E-30): only page, surfaces, felt, text and shadows change. Cards, fever scale and the
// trump indicator keep the design-system colours in every theme.

export type ThemeId = "creme" | "dunkel" | "filztisch" | "nacht";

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
}

const SHARED = { banner: "#F9AD3D", "banner-ink": "#1A364E" };

export const THEMES: Record<ThemeId, Theme> = {
  creme: {
    id: "creme",
    dark: false,
    tokens: {
      ...SHARED,
      bg: "#FBF5E4",
      ink: "#1A364E",
      "ink-muted": "#4D6274",
      surface: "#FFFFFF",
      "surface-2": "#FBF5E4",
      "surface-ink": "#1A364E",
      "surface-muted": "#4D6274",
      line: "#1A364E",
      "toast-bg": "#1A364E",
      "toast-ink": "#FBF5E4",
      "wordmark-stich": "#E43738",
      "turn-ink": "#C42A2C",
      "hot-ink": "#C42A2C",
      "cool-ink": "#2B7593",
      felt: "#1F5744",
      "felt-light": "#2E7A5F",
      "felt-ink": "#FBF5E4",
      "felt-muted": "#CBE3D6",
      shadow: "#1A364E",
    },
  },
  dunkel: {
    id: "dunkel",
    dark: true,
    tokens: {
      ...SHARED,
      bg: "#0F2233",
      ink: "#FBF5E4",
      "ink-muted": "#B9C6D1",
      surface: "#1A364E",
      "surface-2": "#25475F",
      "surface-ink": "#FBF5E4",
      "surface-muted": "#B9C6D1",
      line: "#8FA6B8",
      "toast-bg": "#FBF5E4",
      "toast-ink": "#1A364E",
      "wordmark-stich": "#F9AD3D",
      "turn-ink": "#F9AD3D",
      "hot-ink": "#FF9B8A",
      "cool-ink": "#8CCBE3",
      felt: "#173449",
      "felt-light": "#24506E",
      "felt-ink": "#FBF5E4",
      "felt-muted": "#C2D3E0",
      shadow: "#000000",
    },
  },
  filztisch: {
    id: "filztisch",
    dark: true,
    tokens: {
      ...SHARED,
      bg: "#1E5B45",
      ink: "#FBF5E4",
      "ink-muted": "#D3E6DA",
      surface: "#FBF5E4",
      "surface-2": "#EFE3C2",
      "surface-ink": "#1A364E",
      "surface-muted": "#4D6274",
      line: "#1A364E",
      "toast-bg": "#1A364E",
      "toast-ink": "#FBF5E4",
      "wordmark-stich": "#F9AD3D",
      "turn-ink": "#F9AD3D",
      "hot-ink": "#C42A2C",
      "cool-ink": "#2B7593",
      felt: "#0C2A20",
      "felt-light": "#1A4D3B",
      "felt-ink": "#FBF5E4",
      "felt-muted": "#CBE3D6",
      shadow: "#04110C",
    },
  },
  nacht: {
    id: "nacht",
    dark: true,
    tokens: {
      ...SHARED,
      bg: "#1D1838",
      ink: "#F4EFFF",
      "ink-muted": "#BFB5DD",
      surface: "#2C2550",
      "surface-2": "#3B3368",
      "surface-ink": "#F4EFFF",
      "surface-muted": "#C9C0E6",
      line: "#9488C7",
      "toast-bg": "#F4EFFF",
      "toast-ink": "#1D1838",
      "wordmark-stich": "#F9AD3D",
      "turn-ink": "#F9AD3D",
      "hot-ink": "#FF9B8A",
      "cool-ink": "#9FD3EA",
      felt: "#2B2552",
      "felt-light": "#41397A",
      "felt-ink": "#F4EFFF",
      "felt-muted": "#D2CAEE",
      shadow: "#07051A",
    },
  },
};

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
