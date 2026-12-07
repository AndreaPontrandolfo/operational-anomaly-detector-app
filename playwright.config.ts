import { defineConfig, devices } from "@playwright/test";

const port = 4173;
const baseURL = `http://localhost:${String(port)}`;

export default defineConfig({
  fullyParallel: false,
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  testDir: "./e2e",
  use: {
    baseURL,
  },
  webServer: {
    command: `pnpm exec vite dev --port ${String(port)} --strictPort`,
    env: {
      DATABASE_PATH: ":memory:",
      DEMO_MODE: "true",
      PLAYWRIGHT: "true",
    },
    reuseExistingServer: false,
    timeout: 120_000,
    url: baseURL,
  },
  workers: 1,
});
