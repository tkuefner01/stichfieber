// Language of this device (E-60): German or English, by default what the browser prefers.
// Kept apart from the other settings, so the landing page can store it without its forced design.

export type Language = "de" | "en";
export type LanguageSetting = "system" | Language;

const KEY = "stichfieber:sprache";

/** German if any preferred browser language is German, otherwise English. */
export function pickLanguage(setting: LanguageSetting, preferred: readonly string[]): Language {
  if (setting !== "system") return setting;
  return preferred.some((tag) => /^de\b/i.test(tag)) ? "de" : "en";
}

export function languageSetting(): LanguageSetting {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "de" || saved === "en" ? saved : "system";
  } catch {
    return "system"; // storage blocked
  }
}

export function currentLanguage(): Language {
  if (typeof document === "undefined") return "de"; // unit tests
  return pickLanguage(languageSetting(), navigator.languages ?? [navigator.language]);
}

/** Store the choice and load the page again in that language; the seat in the room stays. */
export function changeLanguage(setting: LanguageSetting): void {
  try {
    localStorage.setItem(KEY, setting);
  } catch {
    return; // without storage the choice would be lost on reload
  }
  location.reload();
}
