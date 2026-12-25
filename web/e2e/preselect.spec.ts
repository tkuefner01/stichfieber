import { expect, test } from "@playwright/test";
import { quiet } from "./quiet";

// E-64: choose cards while the others act; nothing is played without a second tap on my own turn.
test("Karten vor dem eigenen Zug auswählen", async ({ page, context }) => {
  await quiet(context);
  await page.goto("/spiel/");
  await page.fill("input[name=spitzname]", "Hannelore");
  await page.getByTestId("erstellen").click();
  for (let i = 0; i < 3; i++) await page.getByTestId("computer-hinzufuegen").click();
  await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(4);
  await page.getByTestId("start").click();
  const main = page.locator("main[data-phase]");
  await expect(main).toBeVisible();

  const quick = { timeout: 1500 };
  const chosen = page.locator("[data-testid=hand] .sf-card.gewaehlt");
  const cards = page.locator("[data-testid=hand] button.sf-card");
  let kept = 0; // chosen early, still chosen on my turn, played only by the button
  let dropped = 0; // chosen early, but not allowed on my turn
  let swaps = 0;
  const seen = async () => ({ phase: await main.getAttribute("data-phase", quick), mine: (await main.getAttribute("data-am-zug", quick)) === "ja" });

  await expect(async () => {
    const { phase, mine } = await seen();
    const hint = page.getByTestId("vorauswahl");
    if (!mine && (await hint.isVisible()) && (phase === "stiche" || phase === "tauschen")) {
      const mark = phase === "stiche" ? ".gewaehlt" : ".markiert";
      if ((await page.locator(`[data-testid=hand] .sf-card${mark}`).count()) === 0) {
        await cards.first().click({ ...quick, position: { x: 12, y: 40 } });
        if (phase === "stiche" && (await hint.isVisible())) await page.screenshot({ path: "test-results/screens/vorauswahl.png" });
      }
      const code = await page.locator(`[data-testid=hand] .sf-card${mark}`).first().getAttribute("data-karte", quick);
      const before = await cards.count();
      await expect(main).toHaveAttribute("data-am-zug", "ja", { timeout: 8000 });
      if ((await seen()).phase !== phase) return expect(kept).toBeGreaterThan(99);
      await page.waitForTimeout(300);
      expect(await cards.count()).toBe(before); // nothing was played by itself
      if (phase === "tauschen") {
        await expect(page.getByTestId("tauschen")).toHaveText("1 Karte tauschen", quick);
        await page.getByTestId("tauschen").click(quick);
        swaps++;
      } else if ((await chosen.count()) === 1) {
        expect(await chosen.getAttribute("data-karte")).toBe(code);
        await page.getByTestId("ausspielen").click(quick);
        await expect(page.locator(`[data-testid=hand] [data-karte="${code}"]`)).toHaveCount(0, quick);
        kept++;
      } else {
        await expect(page.locator(`[data-testid=hand] [data-karte="${code}"]`)).toHaveAttribute("aria-disabled", "true", quick);
        dropped++;
      }
    } else if (mine) {
      if (phase === "trumpf") await page.locator(".trumpf-wahl button").first().click(quick);
      if (phase === "tauschen") await page.getByTestId("tauschen").click(quick);
      if (phase === "entscheiden") await page.getByTestId("mitspielen").click(quick);
      if (phase === "stiche") {
        await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click({ ...quick, position: { x: 12, y: 40 } });
        await page.getByTestId("ausspielen").click(quick);
      }
    }
    if (await page.getByTestId("weiter").isVisible()) await page.getByTestId("weiter").click(quick);
    console.log(JSON.stringify({ kept, dropped, swaps }));
    expect(kept).toBeGreaterThan(1);
    expect(dropped).toBeGreaterThan(0);
    expect(swaps).toBeGreaterThan(0);
  }).toPass({ timeout: 90_000, intervals: [60] });
});
