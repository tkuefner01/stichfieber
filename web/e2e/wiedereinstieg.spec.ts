import { expect, test } from "@playwright/test";
import { quiet } from "./quiet";

// E-69: back to the own seat on every way, also while a game is running.
test("Zurück an den eigenen Platz: Code von Hand, Tischlink dazwischen", async ({ page, context }) => {
  await quiet(context);
  await page.goto("/spiel/");
  await page.fill("input[name=spitzname]", "Anna");
  await page.getByTestId("erstellen").click();
  const code = (await page.getByTestId("raumcode").textContent())!.trim();
  for (let i = 1; i <= 2; i++) {
    await page.getByTestId("computer-hinzufuegen").click();
    await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(1 + i);
  }
  await page.getByTestId("start").click();
  await expect(page.getByTestId("hand")).toBeVisible();

  // Typed by hand on the start page, although new players could not join any more.
  await page.goto("/spiel/");
  await page.fill("input[name=raum]", code);
  await page.getByTestId("beitreten").click();
  await expect(page.getByTestId("hand")).toBeVisible();
  expect(new URL(page.url()).search).toBe(`?raum=${code}`);

  // The table link shows the table; the player link leads back to the cards.
  await page.goto(`/spiel/?tisch=${code}`);
  await expect(page.getByTestId("tisch")).toBeVisible();
  await expect(page.getByTestId("hand")).toHaveCount(0);
  await page.goto(`/spiel/?raum=${code}`);
  await expect(page.getByTestId("hand")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-rolle", "spieler");

  // The button on the start page as well.
  await page.goto("/spiel/");
  await page.getByTestId("zurueck").click();
  await expect(page.getByTestId("hand")).toBeVisible();
});
