// All views at fixed moments (stage.ts), in every design: is everything within the window, and is it
// visible who is away? The game states come from here, so this takes seconds, not whole games.
import { expect, test, type Page } from "@playwright/test";
import { outside } from "./measure";
import { MOMENTS, stage, viewOf, type Moment, type Stage } from "./stage";

declare const process: { env: Record<string, string | undefined> }; // no @types/node in this project
const SHOTS = process.env.E2E_BILDER; // folder: also keep a picture of every moment

const THEMES = { stichfieber: ["creme", "dunkel"], fieberglas: ["tageslicht", "abendlicht"], nachtrunde: ["morgen", "nachtrunde"], klar: ["hell", "kontrast"] } as const;
const DESIGNS = Object.keys(THEMES) as (keyof typeof THEMES)[];
const PHONES = [
  [390, 664],
  [320, 568],
  [740, 360],
] as const;
const RUNNING = MOMENTS.filter((m) => !["lobby", "wertung", "ende"].includes(m));

test.describe.configure({ mode: "parallel" });

/** Shows a moment and waits for its screen; the pause after the last trick (E-58) is skipped. */
async function show(page: Page, s: Stage, moment: Moment, options: Parameters<typeof viewOf>[1] = {}) {
  s.show(viewOf(moment, options));
  if (moment === "wertung" || moment === "ende") {
    const pause = page.getByTestId("pause-weiter");
    await page.locator(`.${moment}`).or(pause).first().waitFor();
    if (await pause.count()) await pause.click();
    await page.locator(`.${moment}`).waitFor();
  } else if (moment !== "lobby") await page.locator(`[data-phase=${viewOf(moment).phase}]`).waitFor();
  await page.waitForTimeout(50); // the list may fold after the first layout
}

for (const design of DESIGNS) {
  test(`Hand, Knopf, Zug und Stich passen ins Fenster (E-71): ${design}`, async ({ page }) => {
    const s = await stage(page, viewOf("trumpf"), { settings: { design, theme: THEMES[design][0] } });
    const cut: string[] = [];
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      for (const away of [true, false])
        for (const moment of RUNNING) {
          await show(page, s, moment, { away });
          const found = await outside(page, [".spiel .sf-hand > *", ".spiel .aktion button", ".spiel .status", ".spiel .stich"]);
          cut.push(...found.map((f) => `${width}x${height} ${moment} ${away ? "mit" : "ohne"} Abwesende ${f}`));
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/${design}-${moment}-${width}${away ? "" : "-alle"}.png` });
        }
    }
    expect(cut).toEqual([]);
  });

  test(`Wer pausiert, ist überall zu sehen (E-70): ${design}`, async ({ page }) => {
    const s = await stage(page, viewOf("lobby"), { settings: { design, theme: THEMES[design][0] } });
    const inRow = (name: string) => page.locator("li, tr, .platz, .spalte").filter({ hasText: name }).last();
    await expect(inRow("Christopher")).toContainText("nicht verbunden");
    await expect(inRow("Dorothea-Marie")).toContainText("Computer spielt");

    await show(page, s, "warten");
    const toggle = page.getByTestId("spielfeld-schalter");
    if ((await toggle.getAttribute("aria-expanded")) === "true") await toggle.click();
    const line = page.getByTestId("abwesend");
    await expect(line).toContainText("Setzt aus: Bernadette");
    await expect(line).toContainText("Nicht verbunden: Christopher");
    await expect(line).toContainText("Computer spielt für Dorothea-Marie");
    await toggle.click();
    await expect(line).toHaveCount(0);
    await expect(inRow("Bernadette").locator("[data-status=ausgesetzt]").first()).toBeVisible();
    await expect(inRow("Christopher").locator("[data-status=getrennt]").first()).toBeVisible();

    await show(page, s, "wertung");
    await expect(inRow("Bernadette").locator("[data-status=ausgesetzt]").first()).toBeVisible();
    await expect(inRow("Christopher").locator("[data-status=getrennt]").first()).toBeVisible();
    await show(page, s, "ende");
    await expect(inRow("Christopher").locator("[data-status=getrennt]").first()).toBeVisible();
    await expect(inRow("Dorothea-Marie").locator("[data-status=vertreten]").first()).toBeVisible();
  });

  test(`Wer pausiert, steht auch auf dem Tisch (E-70): ${design}`, async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 810 });
    const s = await stage(page, viewOf("lobby", { table: true }), { table: true, settings: { design, theme: THEMES[design][0] } });
    await expect(page.locator(".sf-players li").filter({ hasText: "Christopher" })).toContainText("nicht verbunden");
    await show(page, s, "stiche", { table: true });
    const seat = (n: number) => page.locator(`[data-testid=platz][data-sitz="${n}"]`);
    await expect(seat(1)).toContainText("setzt aus");
    await expect(seat(2)).toContainText("nicht verbunden");
    await expect(seat(3)).toContainText("Computer spielt");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${design}-tisch.png` });
  });
}
