import { defineConfig, devices } from "@playwright/test";

// E-67: the server changes while four phones play. Needs the Firestore emulator
// (scripts/firestore-emulator.sh), so it is not part of `npm run e2e`.
export default defineConfig({
  testDir: "e2e",
  testMatch: "uebergabe.spec.ts",
  timeout: 3 * 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: { ...devices["iPhone 13"], baseURL: "http://localhost:8127", locale: "de-DE", screenshot: "only-on-failure" },
  webServer: {
    command:
      "env -u GOOGLE_CLOUD_PROJECT FIRESTORE_EMULATOR_HOST=localhost:8080 STICHFIEBER_TEST_SEED=7 STICHFIEBER_TEST_START_POINTS=11 uv run python scripts/umschalter.py",
    cwd: "..",
    url: "http://localhost:8127/healthz",
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    timeout: 60_000,
  },
});
