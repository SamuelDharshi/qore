import { defineConfig } from "@playwright/test";

// Runs against the REAL stack: the web app, the agent processes and the live
// QoreChain testnet. Nothing is intercepted or replaced (see e2e/no-interception.spec.ts).
//
//   pnpm e2e                    read-only against http://localhost:3000
//   pnpm e2e:write              also runs the tests that send testnet transactions
//   E2E_BASE_URL=https://… pnpm e2e    against another deployment (starts nothing locally)
const external = !!process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1, // the crew's chain accounts are shared, so tests run one at a time
  retries: 0,
  timeout: 10 * 60_000, // a real crew run calls models and waits for blocks
  expect: { timeout: 20_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]],
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.platform === "win32" ? "msedge" : undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  webServer: external
    ? undefined
    : [
        { command: "pnpm agents", url: "http://127.0.0.1:8800/health", reuseExistingServer: true, timeout: 180_000 },
        { command: "pnpm --filter @evac/web start", url: "http://localhost:3000", reuseExistingServer: true, timeout: 180_000 },
      ],
});
