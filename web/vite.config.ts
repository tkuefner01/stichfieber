import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";

// E-27: the game lives under /spiel/. In development Vite proxies the API to uvicorn.
export default defineConfig({
  base: "/spiel/",
  plugins: [preact()],
  server: {
    host: true,
    proxy: {
      "/api": "http://localhost:8000",
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // E-52: second entry for the landing page; uvicorn serves dist/landing.html under /.
    // E-68: third entry for the usage numbers under /zahlen.
    rollupOptions: { input: { spiel: "index.html", landing: "landing.html", zahlen: "zahlen.html" } },
  },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node" },
});
