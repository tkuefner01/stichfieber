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

  await expect(page.getByTestId("fassung")).toHaveText("Version lokal"); // E-75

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
  await expect(page.getByTestId("fassung")).toHaveText("Version lokal");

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

// E-57: the imprint keeps the e-mail address and leads to the contact form; the local server
// only logs messages (no SMTP), so sending succeeds without mailing anything.
test("Kontaktformular aus dem Impressum", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/impressum");
  await expect(page.getByTestId("email")).toHaveText(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  await expect(page.getByTestId("email")).toHaveAttribute("href", /^mailto:/);
  await page.getByTestId("link-kontakt").click();
  await expect(page).toHaveURL(/\/kontakt$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kontakt");
  await expect(page.locator("input[name=webseite]")).not.toBeInViewport(); // honeypot

  await page.getByTestId("kontakt-senden").click();
  await expect(page.getByTestId("kontakt-fehler")).toContainText("10 bis 3000 Zeichen");

  await page.fill("input[name=name]", "Testerin");
  await page.fill("textarea[name=nachricht]", "Ein Gruß aus dem Browser-Test, alles läuft.");
  await page.fill("input[name=email]", "keine adresse");
  await page.getByTestId("kontakt-senden").click();
  await expect(page.getByTestId("kontakt-fehler")).toContainText("E-Mail-Adresse");
  await page.fill("input[name=email]", "testerin@example.org");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, "waagrechtes Scrollen").toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/screens/kontakt-${test.info().project.name}.png`, fullPage: true });

  const sent = page.waitForResponse((r) => r.url().endsWith("/api/kontakt"));
  await page.getByTestId("kontakt-senden").click();
  expect((await sent).status()).toBe(202);
  await expect(page.getByTestId("kontakt-danke")).toContainText("angekommen");
  await page.screenshot({ path: `test-results/screens/kontakt-danke-${test.info().project.name}.png` });

  expect(errors, "Seitenfehler").toEqual([]);
});
