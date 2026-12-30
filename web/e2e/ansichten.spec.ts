// All views at fixed moments (stage.ts), in every design: is everything within the window, and is it
// visible who is away? The game states come from here, so this takes seconds, not whole games.
import { expect, test, type Page } from "@playwright/test";
import { outside, smallTargets, smallText, violations } from "./measure";
import { MOMENTS, practiceMoments, stage, viewOf, type Moment, type Stage } from "./stage";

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

  test(`Übungssätze passen ins Fenster und sind lesbar (E-76): ${design}`, async ({ page }) => {
    const moments = practiceMoments();
    const s = await stage(page, moments.trumpf!, { settings: { design, theme: THEMES[design][0] } });
    const found: string[] = [];
    let version = 5;
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      for (const [name, view] of Object.entries(moments)) {
        s.show({ ...view, version: ++version });
        const pause = page.getByTestId("pause-weiter");
        await page.locator(`main[data-version="${version}"]`).waitFor();
        if (await pause.count()) await pause.click();
        await page.getByTestId("uebungssatz").waitFor();
        await page.waitForTimeout(50);
        const parts = view.phase === "wertung" || view.phase === "ende" ? [] : [".spiel .sf-hand > *", ".spiel .aktion button", ".spiel .status", ".spiel .stich", ".uebungssatz"];
        found.push(...(await outside(page, parts)).map((f) => `${width}x${height} ${name} ${f}`));
        if (view.phase === "wertung" || view.phase === "ende") {
          await expect(page.getByRole("button", { name: "Noch eine Runde" })).toBeVisible();
          await expect(page.getByTestId("uebung-fertig")).toBeVisible();
        }
        // The sentence must not push the trick under the turn line.
        const covered = await page.evaluate(() => {
          const dock = document.querySelector(".spiel-dock")?.getBoundingClientRect();
          const trick = document.querySelector(".spiel .stich")?.getBoundingClientRect();
          return !!dock && !!trick && dock.left < trick.right && trick.bottom > dock.top + 1 && trick.top < dock.bottom;
        });
        if (covered) found.push(`${width}x${height} ${name}: Stich verdeckt`);
        if (width === 390) {
          const all = [...(await violations(page)), ...(await smallTargets(page, 44)), ...(await smallText(page, design === "klar" ? 18 : 13))];
          found.push(...all.map((f) => `${name}: ${f}`));
        }
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/uebung-${design}-${name.replaceAll(" ", "-")}-${width}.png` });
      }
    }
    expect(found).toEqual([]);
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

  for (const theme of THEMES[design]) {
    test(`Kontrast, Struktur, Schrift und Tippflächen: ${design} ${theme}`, async ({ page }) => {
      const s = await stage(page, viewOf("lobby"), { settings: { design, theme } });
      const found = new Map<string, Set<string>>();
      const check = async (where: string) => {
        const all = [...(await violations(page)), ...(await smallTargets(page, 44)), ...(await smallText(page, design === "klar" ? 18 : 13))];
        for (const f of all) found.set(f, (found.get(f) ?? new Set()).add(where));
      };
      for (const moment of MOMENTS) {
        await show(page, s, moment);
        await check(moment);
      }
      await page.getByTestId("einstellungen").click();
      await check("Einstellungen");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${design}-${theme}-blatt.png` });
      await page.getByTestId("einstellungen-schliessen").click();
      await page.getByTestId("hilfe").click();
      await check("Regeln");
      await page.getByTestId("regeln-schliessen").click();
      expect([...found].map(([what, where]) => `${what} @ ${[...where].join(", ")}`)).toEqual([]);
    });
  }
}

test("Fenster halten den Fokus und geben ihn zurück", async ({ page }) => {
  const s = await stage(page, viewOf("warten"));
  await page.getByTestId("einstellungen").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("einstellungen-schliessen")).toBeFocused();
  // A new view must not move the focus.
  await page.getByTestId("raum-schliessen").focus();
  s.show({ ...viewOf("warten"), version: 6 });
  await expect(page.locator("main[data-version='6']")).toBeVisible();
  await expect(page.getByTestId("raum-schliessen")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("einstellungen-schliessen")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("raum-schliessen")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("einstellungen-blatt")).toHaveCount(0);
  await expect(page.getByTestId("einstellungen")).toBeFocused();
});

test("Zuletzt gelegte Karte wird angesagt, auch in „Klar“; kurz vor Ablauf steht, was passiert (R-15)", async ({ page }) => {
  const s = await stage(page, viewOf("warten"), { settings: { design: "klar" } });
  s.show(viewOf("stiche"));
  await expect(page.getByTestId("gelegt")).toHaveText("Mia legt Herz 10");
  s.show({ ...viewOf("stiche"), version: 6, frist: 16 });
  await expect(page.getByTestId("hinweis")).toContainText("dann wird eine Karte für dich gelegt");
});

test("Der Startknopf sagt, was fehlt", async ({ page }) => {
  const view = viewOf("lobby", { away: false });
  await stage(page, { ...view, spieler: view.spieler.slice(0, 2), gastgeber_aktionen: { start: false, weiter: false, neues_spiel: false } });
  await page.getByTestId("start").click({ force: true });
  await expect(page.getByTestId("hinweis")).toContainText("Noch 1 Spieler fehlt");
  await page.addInitScript(() => localStorage.clear());
  await page.goto("/spiel/");
  await page.getByTestId("erstellen").click();
  await expect(page.getByRole("alert")).toContainText("Spitznamen");
  await expect(page.locator("input[name=spitzname]")).toBeFocused();
});

test("Tablet: kein Knopf liegt über Raumcode, Zuganzeige oder Trumpf", async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 810 });
  for (const design of DESIGNS) {
    await page.addInitScript((d) => localStorage.setItem("stichfieber:einstellungen", JSON.stringify({ sound: false, motion: "aus", design: d })), design);
    const s = await stage(page, viewOf("stiche", { table: true }), { table: true, settings: { design } });
    void s;
    await expect(page.locator("main")).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll(".einstellungen-knopf")].map((b) => b.getBoundingClientRect());
      return [".code", ".status", "[data-testid=trumpf]"].filter((sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return !!r && (r.top < 0 || buttons.some((b) => r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom));
      });
    });
    expect(overlaps, design).toEqual([]);
    const turn = await page.locator(".status .zug").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(turn, `${design}: Zuganzeige gekürzt`).toBeLessThanOrEqual(0);
  }
});

const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1";

/** Places next to each other, the hardest case, and a mixed one (E-78). */
const SEATINGS = [
  [0, 1, 2, 3, 4],
  [0, 2, 3, 5, 6],
];
const TABLETS = [
  { width: 1024, height: 768 },
  { width: 1080, height: 810 },
  { width: 1112, height: 834 },
  { width: 1366, height: 1024 },
];

/** Elements that something else covers at the centre or near a corner. */
function hidden(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((list) => {
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(list)) {
      const b = el.getBoundingClientRect();
      const points = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]] as const;
      for (const [x, y] of points) {
        const top = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y);
        if (top && !el.contains(top) && !top.contains(el)) found.push(`${el.className} ${el.textContent} unter ${top.className || top.tagName}`);
      }
    }
    return [...new Set(found)];
  }, selector);
}

/** Name plates and cards that cover each other or leave the table area, more than 2 px. */
function covered(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const area = document.querySelector(".tischflaeche")!.getBoundingClientRect();
    const items = [...document.querySelectorAll<HTMLElement>(".tischflaeche .platz, .tischflaeche .stichkarte .sf-card, .tisch-drehen")].map((el) => ({
      name: el.dataset.sitz ? `Platz ${el.dataset.sitz}` : el.closest<HTMLElement>("[data-sitz-karte]") ? `Karte ${el.closest<HTMLElement>("[data-sitz-karte]")!.dataset.sitzKarte}` : "Drehknopf",
      box: el.getBoundingClientRect(),
    }));
    const found: string[] = [];
    items.forEach((a, i) => {
      const out = Math.max(-a.box.left, a.box.right - innerWidth, a.box.bottom - innerHeight, area.top - a.box.top);
      if (out > 2) found.push(`${a.name} ragt ${Math.round(out)} px hinaus`);
      for (const b of items.slice(i + 1)) {
        const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 2 && y > 2) found.push(`${a.name} / ${b.name}: ${Math.round(x)}x${Math.round(y)}`);
      }
    });
    return found;
  });
}

for (const design of DESIGNS.filter((d) => d !== "klar")) {
  test(`Gewählte Plätze am Tisch, in jeder Drehung (E-78): ${design}`, async ({ page }) => {
    const full = viewOf("stiche", { table: true });
    const views = SEATINGS.map((places) => ({
      ...full,
      stich: [...full.stich, { sitz: 0, karte: "H-A" }, { sitz: 1, karte: "H-9" }],
      spieler: full.spieler.map((p, i) => ({ ...p, platz: places[i]! })),
    }));
    await page.setViewportSize(TABLETS[0]!);
    const s = await stage(page, views[0]!, { table: true, settings: { design, theme: THEMES[design][0] } });
    const found: string[] = [];
    for (const [n, view] of views.entries()) {
      s.show({ ...view, version: 10 + n });
      await expect(page.locator(`main[data-version="${10 + n}"]`)).toBeVisible();
      for (let turn = 0; turn < 8; turn++) {
        for (const size of TABLETS) {
          await page.setViewportSize(size);
          found.push(...(await covered(page)).map((c) => `${size.width}x${size.height} Sitze ${SEATINGS[n]} Drehung ${turn}: ${c}`));
          if (SHOTS && n === 0 && turn === 0) await page.screenshot({ path: `${SHOTS}/plaetze-${design}-${size.width}.png` });
        }
        await page.getByTestId("tisch-drehen").click();
      }
    }
    expect(found).toEqual([]);
  });

  test(`Platzwahl in der Lobby des Tablets (E-78): ${design}`, async ({ page }) => {
    await page.setViewportSize(TABLETS[0]!);
    const sent: { art: string; daten: unknown }[] = [];
    await stage(page, viewOf("lobby", { table: true }), { table: true, settings: { design, theme: THEMES[design][0] }, sent });
    const chair = (slot: number) => page.locator(`.stuhl[data-stelle="${slot}"]`);
    await expect(chair(0)).toHaveAccessibleName("unten: Maximiliane");
    for (const size of TABLETS) {
      await page.setViewportSize(size);
      expect(await outside(page, [".stuhl", ".platzwahl .mitte", ".sf-players li", "[data-testid=start]"]), `${size.width}`).toEqual([]);
      expect(await hidden(page, ".stuhl, .tisch-drehen, .platzfrage, .sf-players button, [data-testid=start]"), `${size.width}`).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/wahl-${design}-${size.width}.png` });
    }
    await chair(1).click(); // nobody chosen yet: only a hint
    await expect(page.getByTestId("hinweis")).toContainText("zuerst auf einen Namen");
    await chair(0).click();
    await expect(page.getByTestId("platzwahl")).toContainText("Wo sitzt Maximiliane?");
    expect([...(await violations(page)), ...(await smallTargets(page, 44)), ...(await smallText(page, 13))]).toEqual([]);
    await chair(1).click();
    expect(sent).toEqual([expect.objectContaining({ art: "platz", daten: { spieler: "s0", platz: 1 } })]);
    // turned by one: the same place is shown one further, and stays so after a reload
    await page.getByTestId("tisch-drehen").click();
    await expect(chair(1)).toHaveAccessibleName("unten links: Maximiliane");
    await page.reload();
    await expect(chair(1)).toHaveAccessibleName("unten links: Maximiliane");
  });
}

test("Anleitung für den Home-Bildschirm passt zum Browser (E-77)", async ({ page, browser }) => {
  await page.goto("/spiel/");
  await page.getByTestId("als-app").locator("summary").click();
  await expect(page.getByTestId("als-app").locator("ol")).toHaveAttribute("data-weg", "iosSafari");
  for (const design of DESIGNS) {
    const context = await browser.newContext({ userAgent: CHROME_IOS, viewport: { width: 320, height: 568 }, locale: "de-DE", hasTouch: true, baseURL: new URL(page.url()).origin });
    await context.addInitScript((d) => localStorage.setItem("stichfieber:einstellungen", JSON.stringify({ sound: false, design: d })), design);
    const chrome = await context.newPage();
    await chrome.goto("/spiel/");
    const hint = chrome.getByTestId("als-app");
    await hint.locator("summary").click();
    await expect(hint).toContainText("Teilen-Symbol, nicht auf das Menü");
    await expect(hint.locator(".teilen-symbol")).toBeVisible();
    expect(await chrome.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect([...(await violations(chrome)), ...(await smallTargets(chrome, 44)), ...(await smallText(chrome, design === "klar" ? 18 : 13))], design).toEqual([]);
    if (SHOTS) await chrome.screenshot({ path: `${SHOTS}/app-${design}.png`, fullPage: true });
    await context.close();
  }
});

test("Als App: Manifest und Symbole sind da (E-74)", async ({ page, request }) => {
  await page.goto("/spiel/");
  const href = await page.locator("link[rel=manifest]").getAttribute("href");
  const answer = await request.get(href!);
  expect(answer.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = (await answer.json()) as { id: string; start_url: string; scope: string; icons: { src: string }[] };
  expect([manifest.id, manifest.start_url, manifest.scope]).toEqual(["/spiel/", "/spiel/", "/spiel/"]);
  const icons = [...manifest.icons.map((i) => `/spiel/${i.src}`), "/spiel/icons/apple-touch-icon.png"];
  for (const icon of icons) expect((await request.get(icon)).headers()["content-type"], icon).toBe("image/png");
  // No service worker: it could hold on to an old version (E-67).
  expect(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0);
});
