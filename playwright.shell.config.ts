import { config } from "dotenv";
import { defineConfig } from "@playwright/test";

// Opt-in QA/E2E environment (git-ignored). No effect when the file is absent.
config({ path: ".env.e2e.local", override: true });

const E2E_SHELL_PORT = Number(process.env.E2E_SHELL_PORT || 3457);
const APP_URL = process.env.APP_URL || `http://localhost:${E2E_SHELL_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  outputDir: "test-results/shell",
  use: {
    baseURL: APP_URL,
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
        command: `npx next start -p ${E2E_SHELL_PORT}`,
        url: APP_URL,
        reuseExistingServer: process.env.CI ? false : !process.env.E2E_SHELL_PORT,
        timeout: 120000,
      },
});
