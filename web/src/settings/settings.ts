// Device settings (E-29): sound, motion and theme, kept in localStorage.

import { useEffect, useState } from "preact/hooks";
import { THEMES, type ThemeId } from "./themes";

export type MotionSetting = "system" | "an" | "aus";
export type ThemeSetting = "system" | ThemeId;

export interface Settings {
  sound: boolean;
  motion: MotionSetting;
  theme: ThemeSetting;
}

export const DEFAULTS: Settings = { sound: true, motion: "system", theme: "system" };
const KEY = "stichfieber:einstellungen";

export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULTS };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    return {
      sound: typeof data.sound === "boolean" ? data.sound : DEFAULTS.sound,
      motion: data.motion === "an" || data.motion === "aus" || data.motion === "system" ? data.motion : DEFAULTS.motion,
      theme:
        data.theme === "system" || (typeof data.theme === "string" && data.theme in THEMES)
          ? (data.theme as ThemeSetting)
          : DEFAULTS.theme,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function resolveTheme(setting: ThemeSetting, prefersDark: boolean): ThemeId {
  if (setting !== "system") return setting;
  return prefersDark ? "dunkel" : "creme";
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
  return resolveMotion(current.motion, reducedQuery?.matches ?? false);
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // private mode: settings stay for this visit only
  }
  applySettings();
  listeners.forEach((fn) => fn(current));
}

/** Write theme tokens and motion flag to <html>; call before the first render. */
export function applySettings(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const theme = THEMES[resolveTheme(current.theme, darkQuery?.matches ?? false)];
  root.dataset.theme = theme.id;
  root.dataset.motion = motionEnabled() ? "an" : "aus";
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(`--${name}`, value);
  root.style.colorScheme = theme.dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.tokens.bg);
}

darkQuery?.addEventListener?.("change", () => current.theme === "system" && applySettings());
reducedQuery?.addEventListener?.("change", () => current.motion === "system" && applySettings());

export function useSettings(): Settings {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    return () => void listeners.delete(setValue);
  }, []);
  return value;
}
