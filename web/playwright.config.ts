import { defineConfig, devices } from "@playwright/test";

declare const process: { env: Record<string, string | undefined> }; // no @types/node in this project
const PORT = Number(process.env.E2E_PORT ?? 8123); // another port lets two runs work side by side

// The e2e test plays a whole game through the UI against a real server with the built
// frontend (`npm run e2e` builds first). In-memory store: Firestore variables are removed.
export default defineConfig({
  testDir: "e2e",
  timeout: 10 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Recording a trace costs more time than the games themselves (tablet test 3.4 min instead of 1).
    // The games are repeatable (E-59), so record one only when needed: E2E_TRACE=1 npm run e2e
    trace: process.env.E2E_TRACE ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
    locale: "de-DE", // E-60: Playwright's default is English; english.spec.ts sets its own
  },
  projects: [
    // Fixed moments without games; run it alone with several workers: npm run e2e:ansichten
    { name: "ansichten", testMatch: ["ansichten.spec.ts"], use: { ...devices["iPhone 13"] } },
    { name: "iphone", testMatch: ["game.spec.ts", "landing.spec.ts", "english.spec.ts", "klar.spec.ts", "preselect.spec.ts", "fassung.spec.ts", "zahlen.spec.ts", "wiedereinstieg.spec.ts", "uebung.spec.ts"], use: { ...devices["iPhone 13"] } },
    // Abnahme Schritt 5: the tablet as table, phones join by its QR code.
    { name: "tablet", testMatch: ["table.spec.ts", "landing.spec.ts", "zahlen.spec.ts"], use: { ...devices["iPad (gen 7) landscape"] } },
  ],
  webServer: {
    // E-59 test mode: fixed shuffle (same game every run), quick computers and a short game;
    // 11 points: a round costs at most 10, so there is always a scoring before the end.
    command: `env -u FIRESTORE_EMULATOR_HOST -u GOOGLE_CLOUD_PROJECT STICHFIEBER_TEST_SEED=7 STICHFIEBER_TEST_START_POINTS=11 STICHFIEBER_TEST_COMPUTER_SECONDS=0.6 ZAHLEN_PASSWORT=nur-fuer-den-browsertest uv run uvicorn server.app:create_app --factory --port ${PORT}`,
    cwd: "..",
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
