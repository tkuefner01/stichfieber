import { expect, test, type Page } from "@playwright/test";
import { quiet } from "./quiet";

// E-76: practise alone against two computers, from the landing page to "Fertig".
const quick = { timeout: 1500 };

/** Plays until the scores are there; collects the sentences by phase. */
async function playRound(page: Page): Promise<Map<string, Set<string>>> {
  const said = new Map<string, Set<string>>();
  const main = page.locator("main[data-phase]");
  await expect(async () => {
    if (await page.getByTestId("pause-weiter").isVisible()) await page.getByTestId("pause-weiter").click(quick);
    const phase = (await main.getAttribute("data-phase", quick))!;
    const mine = (await main.getAttribute("data-am-zug", quick)) === "ja";
    const sentence = page.getByTestId("uebungssatz");
    if (await sentence.isVisible()) said.set(phase, (said.get(phase) ?? new Set()).add((await sentence.textContent(quick))!));
    expect(await page.locator(".sf-countdown").count(), "kein Countdown").toBe(0);
    if (mine && phase === "trumpf") await page.locator(".trumpf-wahl button").nth(2).click(quick);
    if (mine && phase === "tauschen") await page.getByTestId("tauschen").click(quick);
    if (mine && phase === "entscheiden") await page.getByTestId("mitspielen").click(quick);
    if (mine && phase === "stiche") {
      await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click({ ...quick, position: { x: 12, y: 40 } });
      await page.getByTestId("ausspielen").click(quick);
    }
    expect(await page.getByTestId("wertung").isVisible()).toBe(true);
  }).toPass({ intervals: [150], timeout: 90_000 });
  return said;
}

test("Übungsrunde von der Startseite bis „Fertig“", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await quiet(context);
  await page.goto("/");
  await page.getByTestId("erst-ueben").click();
  await expect(page.getByTestId("hand")).toBeVisible(); // no lobby, no code, no nickname
  await expect(page.locator(".ich-name")).toHaveText("Du");
  await expect(page.getByTestId("uebungssatz")).toBeVisible();

  // A reload in the middle comes back to the same round.
  const room = new URL(page.url()).search;
  expect(room).toMatch(/^\?raum=/);
  await page.reload();
  await expect(page.getByTestId("hand")).toBeVisible();
  expect(new URL(page.url()).search).toBe(room);

  // So does the button on the start page, in place of a second practice round.
  await page.goto("/spiel/");
  await expect(page.getByTestId("ueben")).toHaveCount(0);
  await expect(page.locator("input[name=spitzname]")).toHaveValue("");
  await expect(page.getByTestId("zurueck")).toHaveText("Übung fortsetzen");
  await page.getByTestId("zurueck").click();

  const said = await playRound(page);
  for (const phase of ["tauschen", "stiche"]) expect(said.get(phase)?.size ?? 0, phase).toBeGreaterThan(0);
  await expect(page.getByTestId("uebungssatz")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/uebung-wertung.png" });

  await expect(page.getByTestId("weiter")).toHaveText("Noch eine Runde");
  await page.getByTestId("weiter").click();
  await expect(page.locator(".unterzeile")).toContainText("Runde 2");
  await page.reload(); // the address must not turn into an invitation afterwards
  await expect(page.getByTestId("hand")).toBeVisible();
  await playRound(page);
  await page.getByTestId("uebung-fertig").click();

  await expect(page.getByTestId("erstellen")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByTestId("zurueck")).toHaveCount(0);
  await expect(page.locator("input[name=raum]")).toHaveValue("");
  expect(new URL(page.url()).search).toBe("");
  expect(errors, "Seitenfehler").toEqual([]);
});

test("Üben mitten in der Runde beenden, der eigene Raum bleibt", async ({ page, context }) => {
  await quiet(context);
  await page.goto("/spiel/");
  await page.fill("input[name=spitzname]", "Anna");
  await page.getByTestId("erstellen").click();
  const code = (await page.getByTestId("raumcode").textContent())!.trim();

  await page.goto("/spiel/");
  await page.getByTestId("ueben").click();
  await expect(page.getByTestId("hand")).toBeVisible();
  await page.getByTestId("einstellungen").click();
  await expect(page.getByTestId("raum-schliessen")).toHaveCount(0);
  await expect(page.getByTestId("spiel-verlassen")).toHaveCount(0);
  await page.getByTestId("uebung-beenden").click();
  await page.getByTestId("spiel-bestaetigen").click();

  await expect(page.getByTestId("zurueck")).toHaveText(`Zurück in Raum ${code}`);
  await expect(page.locator("input[name=spitzname]")).toHaveValue("Anna");
  await expect(page.getByTestId("ueben")).toBeVisible();
});
