import { expect, test, type Page } from "@playwright/test";
import { quiet } from "./quiet";

const CONTROL = "http://127.0.0.1:8128/";
const quick = { timeout: 1500 };

async function state(page: Page) {
  return page.locator("main[data-phase]").evaluate((el) => {
    const hand = [...document.querySelectorAll("[data-testid=hand] [data-karte]")].map((c) => c.getAttribute("data-karte"));
    return { phase: el.getAttribute("data-phase"), mine: el.getAttribute("data-am-zug") === "ja", version: Number(el.getAttribute("data-version")), hand };
  });
}

async function move(page: Page, phase: string | null) {
  if (phase === "trumpf") await page.locator(".trumpf-wahl button").first().click(quick);
  if (phase === "tauschen") await page.getByTestId("tauschen").click(quick);
  if (phase === "entscheiden") await page.getByTestId("mitspielen").click(quick);
  if (phase === "stiche") {
    await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click({ ...quick, position: { x: 12, y: 40 } });
    await page.getByTestId("ausspielen").click(quick);
  }
}

test("Vier Handys spielen weiter, während der Server wechselt", async ({ browser }) => {
  const pages: Page[] = [];
  const errors: string[] = [];
  for (const name of ["Anna", "Bernd", "Clara", "Dieter"]) {
    const context = await browser.newContext();
    await quiet(context);
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    pages.push(page);
    if (name === "Anna") {
      await page.goto("/spiel/");
      await page.fill("input[name=spitzname]", name);
      await page.getByTestId("erstellen").click();
    } else {
      await page.goto(`/spiel/?raum=${(await pages[0]!.getByTestId("raumcode").textContent())!.trim()}`);
      await page.fill("input[name=spitzname]", name);
      await page.getByTestId("beitreten").click();
    }
    await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(pages.length);
  }
  await pages[0]!.getByTestId("start").click();
  for (const page of pages) await expect(page.locator("main[data-phase=trumpf]")).toBeVisible();

  const switched = new Set<string>();
  const seconds: number[] = [];
  await expect(async () => {
    const states = await Promise.all(pages.map(state));
    const phase = states[0]!.phase!;
    const together = states.every((s) => s.version === states[0]!.version);
    if (together && ["tauschen", "stiche"].includes(phase) && !switched.has(phase)) {
      switched.add(phase);
      // The player to act taps at the very moment the server changes.
      const actor = pages[states.findIndex((s) => s.mine)]!;
      const from = Date.now();
      const change = pages[0]!.request.get(CONTROL, { timeout: 30_000 });
      await pages[0]!.waitForTimeout(phase === "stiche" ? 900 : 0);
      await move(actor, phase).catch(() => {});
      expect((await change).ok()).toBe(true);
      const began = Date.now();
      if (phase === "stiche") await pages[1]!.screenshot({ path: "test-results/screens/umzug.png" });
      for (const page of pages) await expect.poll(async () => (await state(page)).version).toBeGreaterThan(states[0]!.version);
      for (const page of pages) await expect(page.locator(".sf-banner")).toHaveCount(0);
      seconds.push((Date.now() - began) / 1000, (began - from) / 1000);
      const after = await Promise.all(pages.map(state));
      after.forEach((s, i) => {
        const gone = states[i]!.hand.filter((c) => !s.hand.includes(c));
        if (phase === "stiche") expect(gone.length, "played cards").toBe(states[i]!.mine ? 1 : 0); // exactly one, exactly once
      });
      return expect(switched.size).toBe(9); // go on
    }
    const mine = states.findIndex((s) => s.mine);
    if (mine >= 0) await move(pages[mine]!, phase);
    const next = pages[0]!.getByTestId("weiter");
    if (phase === "wertung" && (await next.isVisible())) await next.click(quick);
    expect(switched.size).toBe(2);
    expect(phase).toBe("wertung");
  }).toPass({ timeout: 120_000, intervals: [80] });
  console.log("Weiterspielen nach / Start des neuen Servers (s):", seconds.join(", "));
  for (const page of pages) await expect(page.getByTestId("wertung")).toBeVisible();
  expect(errors).toEqual([]);
});
