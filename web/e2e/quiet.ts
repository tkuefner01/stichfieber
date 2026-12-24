import type { BrowserContext } from "@playwright/test";

/**
 * Test browsers stay silent: sound is switched off in the device settings (E-29) before every
 * page load, other settings preset by a test are kept. Add it after any preset init script.
 */
export async function quiet(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const key = "stichfieber:einstellungen";
    let saved: Record<string, unknown> = {};
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
    } catch {
      saved = {};
    }
    localStorage.setItem(key, JSON.stringify({ ...saved, sound: false }));
  });
}
