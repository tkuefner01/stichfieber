// Device settings (E-29): sound, motion, design (E-49) and theme, kept in localStorage.

import { useEffect, useState } from "preact/hooks";
import { DEFAULT_DESIGN, DESIGNS, getDesign, type Design, type DesignId } from "../designs";
import type { Theme, ThemeId } from "./themes";

export type MotionSetting = "system" | "an" | "aus";
export type ThemeSetting = "system" | ThemeId;

export interface Settings {
  sound: boolean;
  motion: MotionSetting;
  design: DesignId;
  theme: ThemeSetting; // "system" or a theme of the chosen design
}

export const DEFAULTS: Settings = { sound: true, motion: "system", design: DEFAULT_DESIGN, theme: "system" };
const KEY = "stichfieber:einstellungen";

export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULTS };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    const design = typeof data.design === "string" && data.design in DESIGNS ? (data.design as DesignId) : DEFAULTS.design;
    const themes = getDesign(design).themes;
    return {
      sound: typeof data.sound === "boolean" ? data.sound : DEFAULTS.sound,
      motion: data.motion === "an" || data.motion === "aus" || data.motion === "system" ? data.motion : DEFAULTS.motion,
      design,
      theme: typeof data.theme === "string" && data.theme in themes ? (data.theme as ThemeId) : DEFAULTS.theme,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function resolveTheme(design: Design, setting: ThemeSetting, prefersDark: boolean): Theme {
  const id = setting !== "system" && design.themes[setting] ? setting : prefersDark ? design.dark : design.light;
  const theme = design.themes[id];
  if (!theme) throw new Error(`design ${design.id} lacks theme ${id}`);
  return theme;
}

export function resolveMotion(setting: MotionSetting, prefersReduced: boolean): boolean {
  if (setting === "system") return !prefersReduced;
  return setting === "an";
}

// ----------------------------------------------------------------- browser side

const media = (query: string) => (typeof matchMedia === "function" ? matchMedia(query) : null);
const darkQuery = media("(prefers-color-scheme: dark)");
const reducedQuery = media("(prefers-reduced-motion: reduce)");

let current: Settings = typeof localStorage !== "undefined" ? parseSettings(localStorage.getItem(KEY)) : { ...DEFAULTS };
const listeners = new Set<(s: Settings) => void>();

export function getSettings(): Settings {
  return current;
}

export function motionEnabled(): boolean {
  if (currentDesign().reduced) return false; // E-61
  return resolveMotion(current.motion, reducedQuery?.matches ?? false);
}

export function currentDesign(): Design {
  return getDesign(current.design);
}

export function updateSettings(patch: Partial<Settings>): void {
  const next = { ...current, ...patch };
  // Another design has other themes: start with its light/dark pair (E-49).
  if (next.theme !== "system" && !getDesign(next.design).themes[next.theme]) next.theme = "system";
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // private mode: settings stay for this visit only
  }
  applySettings();
  listeners.forEach((fn) => fn(current));
}

/**
 * Show one design on this page only (landing page, E-52): kept in memory, never saved,
 * so the game keeps the device's own choice. The theme follows the system.
 */
export function forceDesign(design: DesignId): void {
  current = { ...current, design, theme: "system" };
  applySettings();
  listeners.forEach((fn) => fn(current));
}

/** E-61: a link with `?ansicht=klar` switches this device once; the parameter then leaves the address. */
export function applyViewFromUrl(): void {
  const url = new URL(location.href);
  if (url.searchParams.get("ansicht") !== "klar") return;
  updateSettings({ design: "klar" });
  url.searchParams.delete("ansicht");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
}

let extraApplied: string[] = [];

/** Write design, theme tokens and motion flag to <html>; call before the first render. */
export function applySettings(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const design = currentDesign();
  const theme = resolveTheme(design, current.theme, darkQuery?.matches ?? false);
  root.dataset.design = design.id;
  root.dataset.theme = theme.id;
  root.dataset.motion = motionEnabled() ? "an" : "aus";
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(`--${name}`, value);
  for (const name of extraApplied) root.style.removeProperty(`--${name}`);
  extraApplied = Object.keys(theme.extra ?? {});
  for (const [name, value] of Object.entries(theme.extra ?? {})) root.style.setProperty(`--${name}`, value);
  root.style.colorScheme = theme.dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.tokens.bg);
}

darkQuery?.addEventListener?.("change", () => current.theme === "system" && applySettings());
reducedQuery?.addEventListener?.("change", () => current.motion === "system" && applySettings());

/** The design of this device, for component variants (E-49). */
export function useDesign(): Design {
  return getDesign(useSettings().design);
}

export function useSettings(): Settings {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    return () => void listeners.delete(setValue);
  }, []);
  return value;
}
