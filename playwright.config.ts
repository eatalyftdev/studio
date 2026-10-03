import { defineConfig, devices } from '@playwright/test';

/**
 * Minimal scroll-regression harness.
 *
 * Scope is deliberately narrow: verify the document is actually scrollable and
 * that `body` is never left `position: fixed` by a leaked lock. That is the
 * failure mode behind "cannot scroll the homepage with finger or mouse", which
 * presents identically for both input types and therefore points at the scroll
 * container rather than at any per-page handler.
 *
 * Set E2E_BASE_URL to test a deployed preview instead of booting the dev
 * server locally.
 */
const PORT = 5000;
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const USE_REMOTE = Boolean(process.env.E2E_BASE_URL);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    // Pixel 5 gives `hasTouch: true`, which is what the touch-scroll assertions
    // require. Without it the wheel path is exercised twice and the finger
    // path is never tested at all.
    { name: 'mobile-chrome', use: { ...devices['Pixel 5'] } },
  ],
  webServer: USE_REMOTE
    ? undefined
    : {
        // `npm run dev` is `node server/dev-server.js`, which boots a
        // PRODUCTION server (`next start`) and therefore requires a completed
        // `.next` build. This repo's production build takes >10 minutes and
        // OOMs on smaller machines, which would make the e2e suite unusable as
        // a routine gate. `next dev` needs no build and compiles routes on
        // demand, so the suite stays runnable.
        command: 'npx next dev -p 5000',
        url: BASE_URL,
        reuseExistingServer: true,
        // A cold homepage compile on this repo is slow.
        timeout: 300_000,
      },
});