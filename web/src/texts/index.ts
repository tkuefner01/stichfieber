// The texts of this device's language (E-60), chosen once when the page loads; switching the
// language reloads the page. Components import `t` from here, never from de.ts or en.ts.

import { currentLanguage, type Language } from "../settings/language";
import { de, type Texts } from "./de";
import { en } from "./en";

export { points, signed } from "./format";
export type { Texts } from "./de";

export const TEXTS: Record<Language, Texts> = { de, en };
export const language: Language = currentLanguage();
export const t: Texts = TEXTS[language];

if (typeof document !== "undefined") document.documentElement.lang = language;

/** The text for an error code of the server; its own German text only for unknown codes. */
export function errorText(code: string, fallback = ""): string {
  return t.errors.codes[code] ?? (fallback || t.errors.generic);
}
