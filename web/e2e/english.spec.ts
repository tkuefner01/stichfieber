import { expect, test, type Page } from "@playwright/test";
import { quiet } from "./quiet";

// E-60: an English browser gets English texts, on the landing page and in a whole round.
test.use({ locale: "en-US" });

const SHOTS = "test-results/screens";
const GERMAN = /[äöüß]|\b(Stich|Stiche|Runde|Herz|Kreuz|Karo|Karte|Karten|Spieler|spielt|Trumpf|Weiter|Punkte|dran)\b/;

/** Everything a person sees or a screen reader reads out. */
async function texts(page: Page): Promise<string> {
  return page.evaluate(() => {
    const labels = [...document.querySelectorAll("[aria-label], [title]")].map((e) => `${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("title") ?? ""}`);
    return [document.title, document.body.innerText, ...labels].join("\n");
  });
}

async function expectEnglish(page: Page, where: string) {
  expect((await texts(page)).replaceAll("Deutsch", "").match(GERMAN)?.[0], where).toBeUndefined();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, `${where}: horizontal scrolling`).toBeLessThanOrEqual(0);
}

test("Landingpage auf Englisch, Umschalter und deutsche Rechtstexte", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByTestId("jetzt-spielen")).toHaveText("Play now");
  await expectEnglish(page, "landing page");
  await page.screenshot({ path: `${SHOTS}/en-landing.png`, fullPage: true });

  await page.goto("/kontakt");
  await expectEnglish(page, "contact");
  await page.goto("/impressum");
  await expect(page.getByTestId("rechtshinweis")).toContainText("only available in German");
  await page.screenshot({ path: `${SHOTS}/en-impressum.png` });

  await page.getByTestId("sprache-de").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.getByTestId("rechtshinweis")).toHaveCount(0);
  // The choice also holds for the game.
  await page.goto("/spiel/");
  await expect(page.getByTestId("erstellen")).toHaveText("Raum erstellen");
});

test("Eine Runde gegen Computer auf Englisch", async ({ context }) => {
  await quiet(context);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/spiel/");
  await expectEnglish(page, "start");
  await page.fill("input[name=spitzname]", "Solo");
  await page.getByTestId("erstellen").click();
  await page.getByTestId("computer-hinzufuegen").click();
  await page.getByTestId("computer-hinzufuegen").click();
  await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(3);
  await expectEnglish(page, "lobby");
  await page.screenshot({ path: `${SHOTS}/en-lobby.png` });
  await page.getByTestId("start").click();

  const main = page.locator("main[data-phase]");
  const seen = new Set<string>();
  let switched = false;
  await expect(async () => {
    const phase = (await main.getAttribute("data-phase")) ?? "";
    if (!seen.has(phase)) {
      seen.add(phase);
      await page.screenshot({ path: `${SHOTS}/en-${phase}.png` });
    }
    await expectEnglish(page, phase);
    if (phase === "stiche" && !switched) {
      // Switching the language reloads the page; the seat in the room stays.
      switched = true;
      await page.getByTestId("hilfe").click();
      await expectEnglish(page, "rules");
      await page.screenshot({ path: `${SHOTS}/en-rules.png` });
      await page.getByTestId("regeln-schliessen").click();
      await page.getByTestId("einstellungen").click();
      await expectEnglish(page, "settings");
      await page.waitForTimeout(500); // let the sheet slide in for the screenshot
      await page.screenshot({ path: `${SHOTS}/en-settings.png` });
      await page.locator("[data-wert=de]").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
      await expect(main).toHaveAttribute("data-phase", /stiche|wertung/);
      await page.getByTestId("einstellungen").click();
      await page.locator("[data-wert=en]").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(main).toBeVisible();
    }
    if ((await main.getAttribute("data-am-zug")) === "ja") await play(page, (await main.getAttribute("data-phase")) ?? "");
    expect(await page.getByTestId("wertung").isVisible()).toBe(true);
  }).toPass({ intervals: [150], timeout: 120_000 });
  await expectEnglish(page, "scoring");
  await page.screenshot({ path: `${SHOTS}/en-wertung.png` });
  expect(switched).toBe(true);
  expect(errors, "page errors").toEqual([]);
});

/** The simplest legal move; a view that changed in between is tried again in the next round. */
async function play(page: Page, phase: string) {
  const click = { timeout: 1500 };
  if (phase === "trumpf") await page.locator(".trumpf-wahl button").first().click(click);
  if (phase === "tauschen") await page.getByTestId("tauschen").click(click);
  if (phase === "entscheiden") await page.getByTestId("mitspielen").click(click);
  if (phase === "stiche") {
    await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click(click);
    await page.getByTestId("ausspielen").click(click);
  }
}
