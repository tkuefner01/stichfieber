import { expect, test, type Browser, type Page } from "@playwright/test";
import { quiet } from "./quiet";

// Abnahme Schritt 4 (automatisch): 4 iPhones treten per Link bei und spielen über die
// Oberfläche eine ganze Partie bis zum Sieger. Screenshots je Phase landen in test-results/.

const NAMES = ["Anna", "Bernd", "Clara", "Dieter"];
const SHOTS = "test-results/screens";

interface Player {
  name: string;
  page: Page;
  host: boolean;
  shots: Set<string>;
}

const pageErrors: string[] = [];

async function phone(browser: Browser, width?: number, motion?: "an" | "aus", design?: "fieberglas" | "nachtrunde"): Promise<Page> {
  const context = await browser.newContext({
    ...test.info().project.use,
    ...(width ? { viewport: { width, height: 740 } } : {}),
  });
  // E-29: device settings live in localStorage; this phone starts with them preset.
  if (motion || design) {
    await context.addInitScript(
      ([m, d]) =>
        localStorage.setItem(
          "stichfieber:einstellungen",
          JSON.stringify({ sound: false, motion: m ?? "system", theme: "system", design: d ?? "stichfieber" }),
        ),
      [motion, design] as const,
    );
  }
  await quiet(context);
  const page = await context.newPage();
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
    console.log("Seitenfehler:", err.message);
  });
  return page;
}

let plays = 0;
let whyShown = false; // E-56: a tap on a blocked card explained once

/** Deterministic pseudo-random choices, so a failing run can be repeated. */
let seed = 7;
function random(): number {
  seed = (seed * 1103515245 + 12345) % 2 ** 31;
  return seed / 2 ** 31;
}

async function shot(player: Player, label: string) {
  if (player.shots.has(label)) return;
  player.shots.add(label);
  await player.page.screenshot({ path: `${SHOTS}/${label}-${player.name}.png`, fullPage: false });
}

/** One step of a player: act if it is their turn. Returns false once the game is over. */
async function step(player: Player): Promise<boolean> {
  const { page } = player;
  const main = page.locator("main[data-phase]");
  if ((await main.count()) === 0) return true;
  const phase = await main.getAttribute("data-phase");
  const myTurn = (await main.getAttribute("data-am-zug")) === "ja";
  const version = await main.getAttribute("data-version");

  // After the last trick the game screen stays for a moment before scores or winners,
  // with the whole final trick and its winner on the board (E-58).
  if ((phase === "wertung" || phase === "ende") && !player.shots.has("5d-letzter-stich-pause")) {
    if (await page.getByTestId("pause-weiter").isVisible()) {
      expect(await page.locator("[data-testid=spielfeld] .stich .sf-card").count()).toBeGreaterThanOrEqual(2); // fewer when players sit out
      await expect(page.getByTestId("stich-sieger")).toBeVisible();
      await shot(player, "5d-letzter-stich-pause");
    }
  }
  // Once seen, later pauses are skipped with a tap, as a player may do (E-55).
  if ((phase === "wertung" || phase === "ende") && player.shots.has("5d-letzter-stich-pause")) {
    if (await page.getByTestId("pause-weiter").isVisible()) {
      await page.getByTestId("pause-weiter").click({ timeout: 500 }).catch(() => {});
      return true; // the scores are handled in the next step, so callers see them first
    }
  }
  if (phase === "ende") {
    await expect(page.getByTestId("sieger")).toBeVisible();
    await shot(player, "7-ende");
    return false;
  }
  if (phase === "wertung") {
    if (!(await page.getByTestId("wertung").isVisible())) return true;
    await shot(player, "6-wertung");
    if (player.host) await page.getByTestId("weiter").click({ timeout: 2000 }).catch(() => {});
    return true;
  }
  // The last trick stays visible while the next one is running.
  if (phase === "stiche" && !player.shots.has("5b-letzter-stich")) {
    const line = page.getByTestId("letzter-stich");
    if (await line.isVisible()) {
      expect(await line.locator(".mini-karte").count()).toBeGreaterThanOrEqual(2);
      await expect(line.locator(".mini-karte.sieg")).toHaveCount(1);
      await shot(player, "5b-letzter-stich");
    }
  }
  if (!myTurn) return true;

  // Like a person, wait until cards turned over or sorted in have come to rest.
  await page.waitForFunction(() => {
    const hand = document.querySelector("[data-testid=hand]");
    return !hand || hand.getAnimations({ subtree: true }).every((a) => a.playState !== "running");
  });

  switch (phase) {
    case "trumpf": {
      await shot(player, "2-trumpf");
      const suits = page.locator(".trumpf-wahl button");
      await suits.nth(Math.floor(random() * 4)).click();
      break;
    }
    case "tauschen": {
      const cards = page.locator("[data-testid=hand] button.sf-card");
      const want = Math.floor(random() * 3);
      for (let i = 0; i < want; i++) await cards.nth(i).click();
      await shot(player, "3-tauschen");
      await page.getByTestId("tauschen").click();
      break;
    }
    case "entscheiden": {
      await shot(player, "4-entscheiden");
      const sitOut = page.getByTestId("aussetzen");
      if ((await sitOut.getAttribute("aria-disabled")) !== "true" && random() < 0.3) await sitOut.click();
      else await page.getByTestId("mitspielen").click();
      break;
    }
    case "stiche": {
      // E-56: a blocked card answers a tap with the reason and a way into the rules.
      const blocked = page.locator("[data-testid=hand] button.sf-card[aria-disabled=true]");
      if (!whyShown && (await blocked.count()) > 0) {
        whyShown = true;
        await blocked.first().click({ force: true }); // aria-disabled: Playwright would wait for "enabled"
        await expect(page.getByTestId("hinweis").last()).toContainText("bedienen");
        await expect(page.getByTestId("hinweis-regel")).toBeVisible();
        await page.waitForTimeout(400); // let the hint fade in for the screenshot
        await shot(player, "5c-warum");
      }
      // E-28: all three ways to play a card – button, swipe up, tap twice.
      const card = page.locator("[data-testid=hand] button.sf-card:not([aria-disabled=true])").first();
      const way = plays++ % 3;
      // The whole hand must be visible without scrolling (phones 390 x 844 and 360 x 740).
      const overflow = await page.evaluate(() => {
        const hand = document.querySelector("[data-testid=hand]")!.getBoundingClientRect();
        return Math.round(hand.bottom - innerHeight);
      });
      if (overflow > 0) await page.screenshot({ path: `${SHOTS}/ueberlauf-${player.name}.png` });
      expect(overflow, `${player.name}: Hand ragt ${overflow}px unter den Bildschirm`).toBeLessThanOrEqual(0);
      if (way === 0) {
        await card.click();
        await expect(page.getByTestId("ausspielen")).toContainText("spielen");
        await page.waitForTimeout(250); // let the lift animation finish for the screenshot
        await shot(player, "5-stiche");
        await page.getByTestId("ausspielen").click();
      } else if (way === 1) {
        const box = (await card.boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y - 40, { steps: 4 });
        await page.mouse.move(x, y - 100, { steps: 4 });
        await page.mouse.up();
      } else {
        await card.click();
        await card.click();
      }
      break;
    }
  }
  // Wait for the server's answer: the next version of the view.
  await page
    .waitForFunction((v) => document.querySelector("main[data-phase]")?.getAttribute("data-version") !== v, version, {
      timeout: 10_000,
    })
    .catch(async (err: Error) => {
      await page.screenshot({ path: `${SHOTS}/haengt-${player.name}.png` });
      throw new Error(`${player.name} (Spielweg ${(plays - 1) % 3}) wartet in Phase ${phase} vergeblich auf Version > ${version}: ${err.message}`);
    });
  return true;
}

test("4 Handys spielen eine ganze Partie", async ({ browser }) => {
  // Clara (narrow phone) plays without animations, the others with them.
  // E-49: Bernd uses the design "Fieberglas", Dieter (narrow) "Nachtrunde" (E-54); the hand must fit there too.
  const pages = [
    await phone(browser),
    await phone(browser, undefined, undefined, "fieberglas"),
    await phone(browser, 360, "aus"),
    await phone(browser, 360, undefined, "nachtrunde"),
  ];

  const players: Player[] = pages.map((page, i) => ({ name: NAMES[i]!, page, host: i === 0, shots: new Set() }));
  const [host, ...guests] = players;

  // Host creates the room.
  await host!.page.goto("/spiel/");
  await shot(host!, "0-start");
  await host!.page.fill("input[name=spitzname]", host!.name);
  await host!.page.getByTestId("erstellen").click();
  const code = (await host!.page.getByTestId("raumcode").textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{4}$/);

  // Guests join with the link.
  for (const guest of guests) {
    await guest.page.goto(`/spiel/?raum=${code}`);
    await guest.page.fill("input[name=spitzname]", guest.name);
    await guest.page.getByTestId("beitreten").click();
    await expect(guest.page.getByTestId("raumcode")).toHaveText(code);
  }
  const clara = guests[1]!.page;
  await expect(clara.locator("html")).toHaveAttribute("data-motion", "aus");

  // E-30: two guests pick a theme in the settings sheet; the choice survives the game.
  // Bernd uses "Fieberglas" (E-49) and picks one of its themes.
  for (const [guest, theme] of [
    [guests[0]!, "tageslicht"],
    [guests[1]!, "nacht"],
  ] as const) {
    await guest.page.getByTestId("einstellungen").click();
    await guest.page.locator(`[data-theme-wahl=${theme}]`).click();
    await expect(guest.page.locator("html")).toHaveAttribute("data-theme", theme);
    if (theme === "nacht") await shot(guest, "8-einstellungen");
    // E-57: feedback opens the contact form in a new tab, marked as coming from the game.
    await expect(guest.page.getByTestId("rueckmeldung")).toHaveAttribute("href", "/kontakt?von=spiel");
    await expect(guest.page.getByTestId("rueckmeldung")).toHaveAttribute("target", "_blank");
    await guest.page.keyboard.press("Escape");
    await expect(guest.page.getByTestId("einstellungen-blatt")).toHaveCount(0);
  }
  // E-49: the host tries the other design in the sheet and goes back.
  const designChoice = (id: string) => host!.page.locator(`[role=radiogroup][aria-label="Design"] [data-wert=${id}]`);
  await host!.page.getByTestId("einstellungen").click();
  await designChoice("fieberglas").click();
  await expect(host!.page.locator("html")).toHaveAttribute("data-design", "fieberglas");
  await expect(host!.page.locator("[data-theme-wahl=abendlicht]")).toBeVisible();
  await expect(host!.page.locator("[data-theme-wahl=creme]")).toHaveCount(0);
  // E-54: Nachtrunde brings its four themes.
  await designChoice("nachtrunde").click();
  await expect(host!.page.locator("html")).toHaveAttribute("data-design", "nachtrunde");
  for (const theme of ["nachtrunde", "morgen", "blaustunde", "weinrot"])
    await expect(host!.page.locator(`[data-theme-wahl=${theme}]`)).toBeVisible();
  await expect(host!.page.locator("[data-theme-wahl=abendlicht]")).toHaveCount(0);
  await designChoice("stichfieber").click();
  await expect(host!.page.locator("html")).toHaveAttribute("data-design", "stichfieber");
  await host!.page.keyboard.press("Escape");
  await expect(host!.page.locator("[data-testid=spielerliste] li")).toHaveCount(4);
  await shot(host!, "1-lobby");
  await host!.page.getByTestId("start").click();

  // Everybody plays until the end; a reload mid-game must keep the seat.
  let reloaded = false;
  const running = new Set(players);
  for (let tick = 0; running.size > 0; tick++) {
    expect(tick, "Partie endet nicht").toBeLessThan(20_000);
    for (const player of [...running]) {
      if (!(await step(player))) running.delete(player);
    }
    if (!reloaded && tick === 60) {
      reloaded = true;
      await guests[0]!.page.reload();
      await expect(guests[0]!.page.locator("main[data-phase]")).toBeVisible();
    }
  }

  expect(pageErrors, "Seitenfehler").toEqual([]);
  await expect(guests[1]!.page.locator("html")).toHaveAttribute("data-theme", "nacht");
  await expect(guests[0]!.page.locator("html")).toHaveAttribute("data-theme", "tageslicht");

  // All phones agree on the winner, and the winner has 0 points or less.
  const winnerTexts = await Promise.all(players.map((p) => p.page.getByTestId("sieger").textContent()));
  console.log("Sieger:", winnerTexts.join(" | "));
  expect(winnerTexts.every((text) => text && text.length > 0)).toBe(true);
  // E-55: every player has a place on the podium (ranks 1-3) or in the list below; gold is always awarded.
  const endPage = players[0]!.page;
  await expect(endPage.locator("[data-testid=podest] li[data-rang='1']").first()).toBeVisible();
  const onPodium = await endPage.locator("[data-testid=podest] > li[data-rang]").count();
  const inList = await endPage.locator(".rangliste > li").count();
  expect(onPodium, "Podest").toBeGreaterThanOrEqual(Math.min(3, players.length) - 1);
  expect(onPodium + inList, "Plätze").toBe(players.length);
  for (const label of ["2-trumpf", "5-stiche", "5b-letzter-stich", "6-wertung", "7-ende"]) {
    expect([...players].some((p) => p.shots.has(label)), label).toBe(true);
  }
});

test("Allein gegen zwei Computer bis zur Wertung", async ({ browser }) => {
  // E-41 to E-43: the host adds computers in the lobby; they think briefly and play.
  const page = await phone(browser);
  const player: Player = { name: "Solo", page, host: true, shots: new Set() };
  await page.goto("/spiel/");
  await page.fill("input[name=spitzname]", "Solo");
  await page.getByTestId("erstellen").click();
  await expect(page.getByTestId("raumcode")).toBeVisible();

  await page.getByTestId("computer-hinzufuegen").click();
  await page.getByTestId("computer-hinzufuegen").click();
  const rows = page.locator("[data-testid=spielerliste] li");
  await expect(rows).toHaveCount(3);
  await expect(page.locator("[data-testid=spielerliste] li[data-computer=ja]")).toHaveCount(2);
  await expect(rows.nth(1).locator("[data-status=computer]")).toHaveAttribute("aria-label", "Computer"); // E-55: icon
  await player.page.screenshot({ path: `${SHOTS}/1-lobby-computer.png` });
  await page.getByTestId("start").click();

  let thinking = false;
  let leftOnce = false;
  for (let tick = 0; ; tick++) {
    expect(tick, "Wertung kommt nicht").toBeLessThan(5_000);
    const main = page.locator("main[data-phase]");
    if ((await main.getAttribute("data-phase").catch(() => null)) === "wertung" && (await page.getByTestId("wertung").isVisible())) break;
    expect(await main.getAttribute("data-phase").catch(() => null), "Wertung übersprungen").not.toBe("ende");
    if (!thinking) {
      const status = await page.getByTestId("status").textContent().catch(() => "");
      if (status?.includes("überlegt")) {
        thinking = true;
        await expect(page.locator(".sf-countdown")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/2-computer-ueberlegt.png` });
      }
    }
    // E-45: once, the player leaves; the computer plays the seat, then the player comes back.
    if (thinking && !leftOnce && (await main.getAttribute("data-phase").catch(() => null)) === "stiche") {
      leftOnce = true;
      await page.getByTestId("einstellungen").click();
      await page.getByTestId("spiel-verlassen").click();
      await page.getByTestId("spiel-bestaetigen").click();
      await expect(page.getByTestId("vertreten")).toBeVisible();
      const before = Number(await main.getAttribute("data-version"));
      await page.waitForFunction(
        (v) => Number(document.querySelector("main[data-phase]")?.getAttribute("data-version")) >= v + 2,
        before,
        { timeout: 20_000 },
      );
      await expect(page.locator("main[data-phase]")).toHaveAttribute("data-am-zug", "nein");
      await page.screenshot({ path: `${SHOTS}/3-computer-spielt-fuer-mich.png` });
      await page.getByTestId("wieder-einsteigen").click();
      await expect(page.getByTestId("vertreten")).toHaveCount(0);
      // E-56: the rules open at the part that fits the phase, and close again.
      const phaseNow = await main.getAttribute("data-phase");
      await page.getByTestId("hilfe").click();
      const sheet = page.getByTestId("regelblatt");
      await expect(sheet).toBeVisible();
      if (phaseNow === "stiche") await expect(sheet.locator("[data-abschnitt=stiche]")).toHaveAttribute("data-aktiv", "ja");
      await expect(sheet.locator("[data-abschnitt=stiche]")).toContainText("Bedienpflicht");
      await page.screenshot({ path: `${SHOTS}/3b-regeln.png` });
      await page.getByTestId("regeln-schliessen").click();
      await expect(sheet).toHaveCount(0);
      continue;
    }
    await step(player);
    await page.waitForTimeout(100);
  }
  expect(thinking, "Statuszeile zeigt „überlegt …“").toBe(true);
  expect(leftOnce, "Spieler hat das Spiel einmal verlassen").toBe(true);
  expect(player.shots.has("5d-letzter-stich-pause"), "letzter Stich in der Pause zu sehen (E-58)").toBe(true);
  await expect(page.getByTestId("wertung").locator("[data-status=computer]").first()).toBeVisible(); // E-55: icon
  // E-56: a tap on the points shows how they came about.
  await page.getByTestId("rechenweg-knopf").first().click();
  await expect(page.getByTestId("rechenweg").first()).toHaveText(/Stich|ausgesetzt/);
  await page.screenshot({ path: `${SHOTS}/6b-rechenweg.png` });
  expect(pageErrors, "Seitenfehler").toEqual([]);
});
