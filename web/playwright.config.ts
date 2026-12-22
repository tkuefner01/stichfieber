import { defineConfig, devices } from "@playwright/test";

const PORT = 8123;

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
    trace: "retain-on-failure",
  },
  projects: [
    { name: "iphone", testMatch: ["game.spec.ts", "landing.spec.ts"], use: { ...devices["iPhone 13"] } },
    // Abnahme Schritt 5: the tablet as table, phones join by its QR code.
    { name: "tablet", testMatch: ["table.spec.ts", "landing.spec.ts"], use: { ...devices["iPad (gen 7) landscape"] } },
  ],
  webServer: {
    command: `env -u FIRESTORE_EMULATOR_HOST -u GOOGLE_CLOUD_PROJECT uv run uvicorn server.app:create_app --factory --port ${PORT}`,
    cwd: "..",
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
