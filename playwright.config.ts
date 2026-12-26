import { defineConfig, devices } from "@playwright/test";

// The tests drive the production build, so run `pnpm build` first. They need no backend: a stand-in
// gateway answers the server's calls, and e2e/support/api.ts answers the browser's.
const APP_PORT = 3102;
const GATEWAY_PORT = 3192;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  timeout: 20_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    serviceWorkers: "block",
    actionTimeout: 5_000,
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "node e2e/support/gateway.mjs",
      env: { PORT: String(GATEWAY_PORT) },
      url: `http://127.0.0.1:${GATEWAY_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      command: `pnpm exec next start --port ${APP_PORT}`,
      env: {
        API_BASE_URL: `http://127.0.0.1:${GATEWAY_PORT}`,
        SESSION_SECRET: "browser-tests-only-0123456789-abcdef",
      },
      url: `http://localhost:${APP_PORT}/en/login`,
      reuseExistingServer: false,
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Pixel 7"] } }],
});
