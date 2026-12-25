import { devices, expect, test, type Page } from "@playwright/test";
import { quiet } from "./quiet";

// E-61: the large, plain view on a narrow phone, with a tablet as table in the same design.
test.use({ viewport: { width: 360, height: 740 } });

const SHOTS = "test-results/screens";

/** Sideways scrolling, tiny text, small buttons; none of them is allowed. */
async function tooSmall(page: Page) {
  return page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    const small: string[] = [];
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement!;
      const text = walker.currentNode.textContent!.trim();
      if (text && visible(el) && !el.closest(".sf-card, .sf-qr, [aria-hidden=true]") && parseFloat(getComputedStyle(el).fontSize) < 18) small.push(text);
    }
    const low = [...document.querySelectorAll("main .sf-btn")].filter((b) => visible(b) && b.getBoundingClientRect().height < 56).map((b) => b.textContent);
    return { sideways: document.documentElement.scrollWidth - innerWidth, small, low };
  });
}

async function expectLarge(page: Page, where: string) {
  expect(await tooSmall(page), where).toEqual({ sideways: 0, small: [], low: [] });
}

/** Pixels by which the hand sticks out below the screen. */
function below(page: Page): Promise<number> {
  return page.evaluate(() => Math.round(document.querySelector("[data-testid=hand]")!.getBoundingClientRect().bottom - innerHeight));
}

let ownCards = 0;

/** Parts of the table that cover each other or stick out of the screen (E-63). */
function tableProblems(tablet: Page): Promise<string[]> {
  return tablet.evaluate(() => {
    const parts = [...document.querySelectorAll(".einstellungen-knopf, .spalten-kopf .sf-trumpf-chip, .spalten-kopf .zug, .schild, .kartenplatz .sf-card, .spalten-fuss .runde, .ansage b, .nachzuegler")]
      .map((el) => ({ name: el.className.toString() || el.tagName, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0);
    const found: string[] = [];
    parts.forEach((a, i) => {
      if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth + 1 || a.r.bottom > innerHeight + 1) found.push(`${a.name} outside`);
      for (const b of parts.slice(i + 1)) {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) found.push(`${a.name} covers ${b.name}`);
      }
    });
    return found;
  });
}

/** The simplest legal move; a view that changed in between is tried again in the next round.
 *  The middle of a card lies under the next one, so tap where its rank and suit are. */
async function play(page: Page, phase: string) {
  const click = { timeout: 1500 };
  if (phase === "trumpf") await page.locator(".trumpf-wahl button").first().click(click);
  if (phase === "tauschen") await page.getByTestId("tauschen").click(click);
  if (phase === "entscheiden") await page.getByTestId("mitspielen").click(click);
  if (phase === "stiche") {
    await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click({ ...click, position: { x: 22, y: 60 } });
    await page.getByTestId("ausspielen").click(click);
    ownCards++;
  }
}

test("Knopf auf der Startseite und Einladungslink schalten auf „Klar“", async ({ page, context }) => {
  await quiet(context);
  await page.goto("/spiel/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-design", "stichfieber");
  await page.getByTestId("ansicht").click();
  await expect(html).toHaveAttribute("data-design", "klar");
  await expect(html).toHaveAttribute("data-motion", "aus");
  await expectLarge(page, "start");
  await page.screenshot({ path: `${SHOTS}/klar-0-start.png` });
  await page.getByTestId("einstellungen").click();
  const sheet = page.getByTestId("einstellungen-blatt");
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), "settings: sideways").toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/klar-0-einstellungen.png` });
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(html).toHaveAttribute("data-design", "klar");
  await page.getByTestId("ansicht").click();
  await expect(html).toHaveAttribute("data-design", "stichfieber");

  // The link switches once and leaves the room code in the address.
  await page.goto("/spiel/?raum=ABCD&ansicht=klar");
  await expect(html).toHaveAttribute("data-design", "klar");
  expect(new URL(page.url()).search).toBe("?raum=ABCD");
  await expect(page.locator("input[name=raum]")).toHaveValue("ABCD");
});

test("Eine Runde in „Klar“, Tablet als Tisch dabei", async ({ page, context, browser }) => {
  await quiet(context);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/spiel/?ansicht=klar");
  await page.fill("input[name=spitzname]", "Hannelore");
  await page.getByTestId("erstellen").click();
  const code = (await page.getByTestId("raumcode").textContent())!.trim();
  await expect(page.getByTestId("link-klar")).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByTestId("computer-hinzufuegen").click();
  await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(4);
  await page.screenshot({ path: `${SHOTS}/klar-1-lobby.png` });
  await page.getByTestId("start").click();

  const main = page.locator("main[data-phase]");
  await expect(main).toBeVisible();
  // Reduced: no list of players, but one tap away; no thermometer, my points as a number.
  await expect(page.getByTestId("spieler")).toHaveCount(0);
  await page.getByTestId("spielfeld-schalter").click();
  await expect(page.getByTestId("spieler")).toHaveCount(3);
  await page.screenshot({ path: `${SHOTS}/klar-2-mitspieler.png` });
  await page.getByTestId("spielfeld-schalter").click();
  await expect(page.getByTestId("spieler")).toHaveCount(0);
  await expect(page.locator(".sf-thermo, .fg-roehre")).toHaveCount(0);
  await expect(page.locator(".ich-kopf [data-testid=punkte]")).toHaveText("11");

  const tableContext = await browser.newContext({ ...devices["iPad (gen 7) landscape"], locale: "de-DE", baseURL: new URL(page.url()).origin });
  await quiet(tableContext);
  const tablet = await tableContext.newPage();
  tablet.on("pageerror", (err) => errors.push(err.message));
  await tablet.goto(`/spiel/?tisch=${code}&ansicht=klar`);
  await expect(tablet.getByTestId("platz")).toHaveCount(4);

  const seen = new Set<string>();
  const once = async (label: string, target = page) => {
    if (seen.has(label)) return;
    seen.add(label);
    await target.screenshot({ path: `${SHOTS}/klar-${label}.png` });
  };
  // Collected instead of thrown: the loop below would only try again and hide them.
  const problems = new Set<string>();
  const check = (ok: boolean, text: string) => void (ok || problems.add(text));
  await expect(async () => {
    const phase = (await main.getAttribute("data-phase")) ?? "";
    const mine = (await main.getAttribute("data-am-zug")) === "ja";
    if (await page.getByTestId("hand").isVisible()) {
      const small = await tooSmall(page);
      check(small.sideways <= 0 && small.small.length === 0 && small.low.length === 0, `${phase}: ${JSON.stringify(small)}`);
      const over = await below(page);
      if (over > 0) await page.screenshot({ path: `${SHOTS}/klar-ueberlauf.png` });
      check(over <= 0, `${phase}: hand ${over}px below the screen`);
      check((await page.getByTestId("letzter-stich").count()) === 0, `${phase}: line about the last trick`);
      check(!/überlegt|spielt aus/.test((await page.getByTestId("status").textContent({ timeout: 1000 })) ?? ""), `${phase}: long status`);
      if (mine) await once(`3-${phase}`);
      if (phase === "stiche" && (await page.locator(".stich figure").count()) >= 3) {
        await once("4-voller-stich");
        check(((await tablet.getByTestId("status").boundingBox())?.width ?? 0) > 100, "table: no room for the status");
        // iPads across and upright, with Safari's bars.
        for (const [width, height] of seen.has("5-tisch") ? [] : [[1024, 660], [810, 1010], [1366, 950], [1080, 735]] as const) {
          await tablet.setViewportSize({ width, height });
          for (const text of await tableProblems(tablet)) problems.add(`table ${width}x${height}: ${text}`);
        }
        await once("5-tisch", tablet);
        // iPhone 13 and iPhone SE with Safari's bars: the hand still fits.
        for (const [width, height] of seen.has("se") ? [] : [[390, 664], [375, 553]] as const) {
          await page.setViewportSize({ width, height });
          await page.screenshot({ path: `${SHOTS}/klar-hoehe-${height}.png` });
          const low = await below(page);
          check(low <= 0, `${width}x${height}: hand ${low}px below the screen`);
        }
        await page.setViewportSize({ width: 360, height: 740 });
        seen.add("se");
      }
    }
    if (mine) await play(page, phase);
    expect(await page.getByTestId("wertung").isVisible()).toBe(true);
  }).toPass({ intervals: [150], timeout: 120_000 });
  expect(ownCards, "cards played by hand, not by the timeout").toBeGreaterThanOrEqual(4);
  expect([...problems], "layout").toEqual([]);
  await expectLarge(page, "scoring");
  await expect(page.locator("[data-testid=wertung] thead th")).toHaveCount(3);
  await page.screenshot({ path: `${SHOTS}/klar-6-wertung.png` });
  await tablet.screenshot({ path: `${SHOTS}/klar-7-tisch-wertung.png` });
  expect(seen.has("3-stiche") && seen.has("se")).toBe(true);
  expect(errors, "page errors").toEqual([]);
  await tableContext.close();
});
