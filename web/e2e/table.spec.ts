import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { quiet } from "./quiet";

// Abnahme Schritt 5 (automatisch): gemischte Runde. Ein Tablet legt den Raum an und ist
// Tisch und Gastgeber; drei Handys treten über den Link im QR-Code bei, eines davon spielt
// „von außerhalb“ mit eingeschalteter Spielfeld-Leiste. Ein zweites Tablet kommt per Code
// dazu (nur Anzeige), das erste lädt einmal neu.

const SHOTS = "test-results/screens";
const NAMES = ["Anna", "Bernd", "Dieter"];
const pageErrors: string[] = [];

function watch(page: Page, who: string) {
  page.on("pageerror", (err) => {
    pageErrors.push(`${who}: ${err.message}`);
    console.log("Seitenfehler", who, err.message);
  });
}

async function phone(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  await quiet(context);
  const page = await context.newPage();
  watch(page, name);
  return page;
}

let seed = 11;
function random(): number {
  seed = (seed * 1103515245 + 12345) % 2 ** 31;
  return seed / 2 ** 31;
}

/** One move of a phone if it is its turn; true if it acted. */
async function move(page: Page): Promise<boolean> {
  const main = page.locator("main[data-phase]");
  if ((await main.count()) === 0 || (await main.getAttribute("data-am-zug")) !== "ja") return false;
  const phase = await main.getAttribute("data-phase");
  const version = await main.getAttribute("data-version");
  await page.waitForFunction(() => {
    const hand = document.querySelector("[data-testid=hand]");
    return !hand || hand.getAnimations({ subtree: true }).every((a) => a.playState !== "running");
  });
  if (phase === "trumpf") await page.locator(".trumpf-wahl button").nth(Math.floor(random() * 4)).click();
  else if (phase === "tauschen") {
    const cards = page.locator("[data-testid=hand] button.sf-card");
    for (let i = 0; i < Math.floor(random() * 3); i++) await cards.nth(i).click();
    await page.getByTestId("tauschen").click();
  } else if (phase === "entscheiden") {
    const sitOut = page.getByTestId("aussetzen");
    await ((await sitOut.getAttribute("aria-disabled")) !== "true" && random() < 0.25 ? sitOut : page.getByTestId("mitspielen")).click();
  } else if (phase === "stiche") {
    await page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first().click();
    await page.getByTestId("ausspielen").click();
  } else return false;
  await page.waitForFunction((v) => document.querySelector("main[data-phase]")?.getAttribute("data-version") !== v, version, {
    timeout: 10_000,
  });
  return true;
}

/** Name, tricks, points and new total of every row of the scoring table. */
function scores(page: Page): Promise<string[][]> {
  // E-56: the open explanation rows on the table are not part of the comparison.
  return page.locator("[data-testid=wertung] tbody tr:not(.rechenweg)").evaluateAll((rows) =>
    rows.map((row) => {
      const cells = [...row.querySelectorAll("td")].slice(0, 3).map((td) => td.textContent ?? "");
      return [...cells, row.querySelector(".sf-fieber .stand")?.textContent ?? ""];
    }),
  );
}

test.beforeEach(async ({ context }) => quiet(context)); // the tablet fixture page stays silent too

test("Tablet als Tisch mit drei Handys, eines von außerhalb", async ({ browser, page: tablet }) => {
  watch(tablet, "Tisch");
  const shots = new Set<string>();
  const shot = async (page: Page, label: string) => {
    if (shots.has(label)) return;
    shots.add(label);
    await page.screenshot({ path: `${SHOTS}/tisch-${label}.png` });
  };

  // The tablet opens a new room as table.
  await tablet.goto("/spiel/");
  await tablet.getByTestId("als-tisch").click();
  await tablet.getByTestId("tisch-erstellen").click();
  await expect(tablet.locator("html")).toHaveAttribute("data-rolle", "tisch");
  const code = (await tablet.getByTestId("raumcode").textContent())!.trim();
  const link = (await tablet.getByTestId("qr").getAttribute("data-link"))!;
  expect(link).toContain(`/spiel/?raum=${code}`);

  // Three phones join with the link from the QR code.
  const phones: Page[] = [];
  for (const name of NAMES) {
    const p = await phone(browser, name);
    await p.goto(link);
    await p.fill("input[name=spitzname]", name);
    await p.getByTestId("beitreten").click();
    await expect(p.getByTestId("raumcode")).toHaveText(code);
    phones.push(p);
  }
  await expect(tablet.locator("[data-testid=spielerliste] li")).toHaveCount(3);
  await shot(tablet, "1-lobby");
  // E-78: Anna sits on the right, not at the bottom; the playing order follows the table.
  const chair = (slot: number) => tablet.locator(`.stuhl[data-stelle="${slot}"]`);
  await chair(0).click();
  await chair(6).click();
  await expect(chair(6)).toHaveAccessibleName("rechts: Anna");
  await expect(tablet.locator("[data-testid=spielerliste] li b")).toHaveText(["Bernd", "Dieter", "Anna"]);
  await tablet.getByTestId("start").click();

  // With a table, phones start without the list of the other players (tisch_verbunden);
  // the player from outside switches it on.
  const [anna, , dieter] = phones;
  await expect(anna!.locator("main[data-phase]")).toBeVisible();
  // E-39: the trick is always shown on the phone; with a table the other players are hidden.
  await expect(anna!.getByTestId("spielfeld")).toHaveCount(1);
  await expect(anna!.getByTestId("spieler")).toHaveCount(0);
  await dieter!.getByTestId("spielfeld-schalter").click();
  await expect(dieter!.getByTestId("spieler")).toHaveCount(2);
  await expect(tablet.locator("[data-testid=platz]")).toHaveCount(3);
  const seat = (name: string) => tablet.getByTestId("platz").filter({ hasText: name });
  const middle = async (name: string) => {
    const box = (await seat(name).boundingBox())!;
    return { x: (box.x + box.width / 2) / tablet.viewportSize()!.width, y: (box.y + box.height / 2) / tablet.viewportSize()!.height };
  };
  expect((await middle("Anna")).x).toBeGreaterThan(0.8);
  expect((await middle("Bernd")).y).toBeLessThan(0.5); // place 3, top left
  // Turned by a quarter in the running game: from the right to the bottom.
  await tablet.getByTestId("tisch-drehen").click();
  await tablet.getByTestId("tisch-drehen").click();
  expect((await middle("Anna")).y).toBeGreaterThan(0.8);

  let second: Page | null = null;
  let reloaded = false;
  let rounds = 0;
  for (let tick = 0; ; tick++) {
    expect(tick, "Partie endet nicht").toBeLessThan(5000);
    const phase = await tablet.locator("main[data-phase]").getAttribute("data-phase");

    if (phase === "ende" && (await tablet.getByTestId("sieger").isVisible())) break;
    if (phase === "wertung" && (await tablet.getByTestId("wertung").isVisible())) {
      rounds++;
      // Points on the table equal those on a phone.
      await expect(anna!.getByTestId("wertung")).toBeVisible();
      const onTable = await scores(tablet);
      const onPhone = await scores(anna!);
      expect(onTable).toEqual(onPhone);
      await expect(tablet.getByTestId("rechenweg").first()).toHaveText(/Stich|ausgesetzt/); // E-56: open on the table
      await shot(tablet, "6-wertung");
      if (second) {
        await expect(second.getByTestId("wertung")).toBeVisible();
        await expect(second.getByTestId("weiter")).toHaveCount(0);
        await shot(second, "6b-wertung-zweiter-tisch");
      }
      await tablet.getByTestId("weiter").click();
      await expect(tablet.getByTestId("wertung")).toHaveCount(0);
      continue;
    }

    if (phase === "trumpf") await shot(tablet, "2-trumpf");
    if (phase === "stiche") {
      // Cards of the trick lie inside the oval.
      const oval = (await tablet.locator(".oval").boundingBox())!;
      for (const card of await tablet.locator(".oval .stichkarte").all()) {
        const box = (await card.boundingBox())!;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        expect(cx > oval.x && cx < oval.x + oval.width && cy > oval.y && cy < oval.y + oval.height).toBe(true);
      }
      const cards = await tablet.locator(".oval .stichkarte").count();
      if (cards >= 2) await shot(tablet, "3-stich");
      if (await tablet.locator(".tisch-kopf .letzter-stich").isVisible()) await shot(tablet, "4-letzter-stich");
    }

    // A second tablet joins by code during the first round; it only shows the game.
    if (!second && phase === "stiche") {
      // E-49, E-54: the second tablet shows the design "Nachtrunde".
      const ctx = await browser.newContext({ ...devices["iPad (gen 7) landscape"] });
      await ctx.addInitScript(() =>
        localStorage.setItem("stichfieber:einstellungen", JSON.stringify({ sound: false, motion: "system", theme: "system", design: "nachtrunde" })),
      );
      await quiet(ctx);
      second = await ctx.newPage();
      watch(second, "zweiter Tisch");
      await second.goto("/spiel/");
      await second.getByTestId("als-tisch").click();
      await second.fill("input[name=tisch-raum]", code);
      await second.getByTestId("tisch-beitreten").click();
      await expect(second.getByTestId("tisch")).toBeVisible();
      await expect(second.locator("html")).toHaveAttribute("data-rolle", "tisch");
      await expect(second.locator("html")).toHaveAttribute("data-design", "nachtrunde");
      await second.screenshot({ path: `${SHOTS}/zweiter-tisch-nachtrunde.png` });
      // E-51: the home button leads to the start page; the session stays and leads back.
      await second.getByTestId("startseite").click();
      await expect(second.getByTestId("zurueck")).toContainText(code);
      await second.getByTestId("zurueck").click();
      await expect(second.getByTestId("tisch")).toBeVisible();
    }
    // The first tablet reloads once in the second round and stays table and host.
    if (!reloaded && rounds === 1 && phase === "stiche") {
      reloaded = true;
      await tablet.reload();
      await expect(tablet.getByTestId("tisch")).toBeVisible();
    }

    for (const p of phones) await move(p);
  }

  await shot(tablet, "7-ende");
  const winnerOnTable = await tablet.getByTestId("sieger").textContent();
  const winnerOnPhone = await dieter!.getByTestId("sieger").textContent();
  console.log("Tisch:", winnerOnTable, "| Handy:", winnerOnPhone);
  expect(winnerOnTable).toBeTruthy();
  expect(reloaded, "Tablet hat einmal neu geladen").toBe(true);

  // E-44: the table ends the game from the settings sheet; everybody is back in the lobby.
  await tablet.getByTestId("einstellungen").click();
  await shot(tablet, "8-spiel-beenden");
  await tablet.getByTestId("spiel-beenden").click();
  await tablet.getByTestId("spiel-bestaetigen").click();
  await expect(tablet.locator("main[data-phase=lobby]")).toBeVisible();
  for (const p of phones) await expect(p.getByTestId("spielerliste")).toBeVisible();
  await expect(tablet.locator("[data-testid=spielerliste] li")).toHaveCount(3);
  expect(pageErrors, "Seitenfehler").toEqual([]);
});
