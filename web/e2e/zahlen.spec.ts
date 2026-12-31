import { expect, test, type Page } from "@playwright/test";

// E-68: usage numbers under /zahlen, behind the password set in playwright.config.ts.
const PASSWORD = "nur-fuer-den-browsertest";

async function noSidewaysScrolling(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, "waagrechtes Scrollen").toBeLessThanOrEqual(0);
}

test("Zahlen: anmelden, umschalten, merken, abmelden", async ({ page }) => {
  const created = await page.request.post("/api/raeume", { data: { rolle: "spieler", spitzname: "Anna" } });
  expect(created.status()).toBe(201);

  await page.goto("/zahlen");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nutzungszahlen");
  await page.getByTestId("passwort").fill("falsches Passwort");
  await page.getByTestId("anzeigen").click();
  await expect(page.getByTestId("zahlen-fehler")).toHaveText("Das Passwort stimmt nicht.");
  await expect(page.getByTestId("tabelle")).toHaveCount(0);

  await page.getByTestId("passwort").fill(PASSWORD);
  await page.getByTestId("anzeigen").click();
  await expect(page.getByTestId("kachel-raeume").locator("dd").first()).not.toHaveText("0");
  await expect(page.getByTestId("zahlen-fehler")).toHaveCount(0);

  await page.getByTestId("wahl-raeume").click();
  await expect(page.getByRole("heading", { name: "Räume je Tag" })).toBeVisible();
  await expect(page.locator(".spalte")).toHaveCount(30);
  await page.getByTestId("balken").focus();
  await expect(page.getByTestId("hinweis")).toHaveText(/: [1-9]\d*$/);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("hinweis")).toHaveText(/: 0$/);
  await page.getByTestId("wahl-wochen").click();
  await expect(page.getByRole("heading", { name: "Räume je Woche" })).toBeVisible();
  await expect(page.locator(".spalte")).toHaveCount(12);
  await expect(page.getByTestId("tabelle").locator("tbody tr")).toHaveCount(33);
  await expect(page.locator("#spitznamen")).toHaveText("Partien je Spitzname, letzte 30 Tage"); // E-73
  await noSidewaysScrolling(page);

  // Not remembered: a reload asks again. Remembered: it does not, until logging out.
  await page.reload();
  await expect(page.getByTestId("passwort")).toHaveValue("");
  await page.getByTestId("passwort").fill(PASSWORD);
  await page.getByTestId("merken").check();
  await page.getByTestId("anzeigen").click();
  await expect(page.getByTestId("tabelle")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("tabelle")).toBeVisible();
  await page.getByTestId("abmelden").click();
  await expect(page.getByTestId("passwort")).toHaveValue("");
  await page.reload();
  await expect(page.getByTestId("anzeigen")).toBeVisible();
  await expect(page.getByTestId("tabelle")).toHaveCount(0);
  expect(await page.context().cookies()).toEqual([]);
});

/** Numbers of a busy month, so that long values and full charts are seen as well. */
function busy(weekly: boolean) {
  const n = weekly ? 12 : 30;
  const spalten = Array.from({ length: n }, (_, i) => (weekly ? `2026-W${41 + i}` : new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10)));
  const factors = {
    aufruf_start: 9,
    aufruf_spiel: 21,
    raum_erstellt: 1,
    raum_ohne_partie: 0.1,
    partie_gestartet: 0.8,
    partie_spieler_4: 0.5,
    dauer_ueber_60: 0.1,
    runde_gespielt: 7,
    runde_herz: 2,
    entscheidung_mitspielen: 14,
    entscheidung_aussetzen: 5,
    kontakt_fehlgeschlagen: 0,
  };
  const wave = (f: number) => spalten.map((_, i) => Math.round(f * (1 + Math.sin(i * 1.7)) * (i + 3)));
  return { spalten, werte: Object.fromEntries(Object.entries(factors).map(([name, f]) => [name, wave(f)])), spitznamen: [["Anna", 12], ["Maximiliane-Charlotte", 9], ["Ben", 1]] };
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`Zahlen: nichts abgeschnitten (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.route("**/api/zahlen?*", (route) => route.fulfill({ json: busy(route.request().url().includes("wochen")) }));
    await page.goto("/zahlen");
    await page.getByTestId("passwort").fill(PASSWORD);
    await page.getByTestId("anzeigen").click();
    const name = test.info().project.name;
    for (const period of ["tage", "wochen"]) {
      await page.getByTestId(`wahl-${period}`).click();
      await page.getByTestId("wahl-aufrufe").click();
      await expect(page.locator(".spalte")).toHaveCount(period === "tage" ? 30 : 12);
      await noSidewaysScrolling(page);
      await page.screenshot({ path: `test-results/screens/zahlen-${name}-${colorScheme}-${period}.png`, fullPage: true });

      // Axis labels, dates and the readout at both ends stay inside the card.
      const card = (await page.locator(".zahlen-karte").first().boundingBox())!;
      for (const column of [page.locator(".spalte").first(), page.locator(".spalte").last()]) {
        await column.dispatchEvent("pointerdown");
        await expect(page.getByTestId("hinweis")).toBeVisible();
        const boxes = await page.locator(".balken :is(.linie span, .datum, .hinweis)").evaluateAll((all) =>
          all.map((e) => {
            const { left, right } = e.getBoundingClientRect();
            return { left, right, text: e.textContent };
          }),
        );
        for (const box of boxes) {
          expect(box.left, `links: ${box.text}`).toBeGreaterThanOrEqual(card.x);
          expect(box.right, `rechts: ${box.text}`).toBeLessThanOrEqual(card.x + card.width);
        }
      }
      await page.locator(".zahlen-karte").first().screenshot({ path: `test-results/screens/zahlen-${name}-${colorScheme}-${period}-hinweis.png` });
    }
  });
}
