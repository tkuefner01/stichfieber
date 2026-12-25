import { expect, test } from "@playwright/test";
import { quiet } from "./quiet";

// E-67: a page opened before a deployment loads the new version in the lobby, once, and keeps its seat.
test("Alte Seite lädt die neue Version in der Lobby und behält ihren Platz", async ({ page, context }) => {
  await quiet(context);
  let loads = 0;
  page.on("load", () => loads++);
  await page.routeWebSocket(/\/ws$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.typ === "willkommen") message.fassung = "spiel-neu.js";
      ws.send(JSON.stringify(message));
    });
  });
  await page.goto("/spiel/");
  await page.fill("input[name=spitzname]", "Anna");
  await page.getByTestId("erstellen").click();
  await expect.poll(() => loads).toBe(2);
  await expect(page.locator("[data-testid=spielerliste] li")).toHaveCount(1);
  await expect(page.locator("[data-testid=spielerliste]")).toContainText("Anna");
  for (let i = 0; i < 2; i++) await page.getByTestId("computer-hinzufuegen").click();
  await page.getByTestId("start").click();
  await expect(page.locator("main[data-phase=trumpf], main[data-phase=tauschen]")).toBeVisible();
  expect(loads).toBe(2);
});
