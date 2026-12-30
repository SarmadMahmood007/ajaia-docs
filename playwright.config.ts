import { defineConfig } from "@playwright/test";

// Runs against the production build with its own local database. DATABASE_URL is cleared so
// these tests can never touch a hosted database, even if .env.local points to one.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: { baseURL: "http://localhost:3200", channel: "chrome", screenshot: "only-on-failure" },
  webServer: {
    command: "npx next start -p 3200",
    url: "http://localhost:3200/login",
    env: { DATABASE_URL: "", LOCAL_DB_DIR: ".data/e2e" },
    timeout: 60_000,
  },
});
