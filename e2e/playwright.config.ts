// fix-33: Playwright-configuratie. De app wordt lokaal geserveerd; Firebase, de AI
// en de CDN's worden in de tests nagebootst (zie support/app.ts).
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:8765", viewport: { width: 1100, height: 900 } },
  webServer: { command: "node support/server.mjs", url: "http://localhost:8765/index.html", reuseExistingServer: true },
});
