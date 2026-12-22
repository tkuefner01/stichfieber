import { expect, test } from "@playwright/test";

// E-52: landing page under /, imprint and privacy policy, always in the design "Fieberglas".
test("Landingpage führt ins Spiel, Impressum und Datenschutz erreichbar", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-design", "fieberglas");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("STICH");
  await expect(page.getByTestId("wertung")).toContainText("+10");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, "waagrechtes Scrollen").toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/screens/landing-${test.info().project.name}.png`, fullPage: true });

  await page.getByTestId("link-impressum").click();
  await expect(page).toHaveURL(/\/impressum$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Impressum");
  await expect(page.getByTestId("anbieter")).toBeVisible();

  await page.getByTestId("link-datenschutz").click();
  await expect(page).toHaveURL(/\/datenschutz$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Datenschutz");

  await page.goto("/");
  await page.getByTestId("jetzt-spielen").click();
  await expect(page).toHaveURL(/\/spiel\/$/);
  await expect(page.getByTestId("erstellen")).toBeVisible();

  expect(errors, "Seitenfehler").toEqual([]);
});

test("Landingpage auf schmalem Handy ohne waagrechtes Scrollen", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("jetzt-spielen")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, "waagrechtes Scrollen bei 360 px").toBeLessThanOrEqual(0);
  await context.close();
});
