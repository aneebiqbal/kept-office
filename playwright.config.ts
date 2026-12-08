import { config } from "dotenv";
import { defineConfig } from "@playwright/test";

// Opt-in QA/E2E environment (git-ignored). No effect when the file is absent.
config({ path: ".env.e2e.local", override: true });

const E2E_PORT = Number(process.env.E2E_PORT || 3000);
const BASE_URL = process.env.APP_URL || `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./src/tests/e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // One retry in CI absorbs latency flakes (remote DB cold starts) without
  // masking real failures — a genuine break fails twice.
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: process.env.APP_URL
    ? undefined
    : {
        // Default (no E2E_PORT) keeps the original `pnpm run dev` behaviour.
        // QA sets E2E_PORT so it never reuses a server on another port.
        command: process.env.E2E_PORT
          ? `pnpm exec next dev -p ${E2E_PORT}`
          : "pnpm run dev",
        url: BASE_URL,
        reuseExistingServer: process.env.CI ? false : !process.env.E2E_PORT,
        timeout: 60000,
      },
});
