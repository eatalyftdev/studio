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
 * server locally. When E2E_AGENCY_EMAIL/PASSWORD are set, an `authenticated`
 * project runs the signed-in manifests smoke using the stored session.
 */
const PORT = 5000;
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const USE_REMOTE = Boolean(process.env.E2E_BASE_URL);
const AUTH_STATE = 'test-results/.auth/agency.json';
const AUTH = Boolean(process.env.E2E_AGENCY_EMAIL && process.env.E2E_AGENCY_PASSWORD);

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
    ...(AUTH ? [{ name: 'setup', testMatch: /auth\.setup\.ts/ }] : []),
    {
      name: 'desktop-chrome',
      testIgnore: /(auth\.setup|manifests-authed)\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Pixel 5 gives `hasTouch: true`, which is what the touch-scroll assertions
    // require. Without it the wheel path is exercised twice and the finger
    // path is never tested at all.
    {
      name: 'mobile-chrome',
      testIgnore: /(auth\.setup|manifests-authed)\.ts/,
      use: { ...devices['Pixel 5'] },
    },
    ...(AUTH
      ? [{
          name: 'authenticated',
          dependencies: ['setup'],
          testMatch: /manifests-authed\.spec\.ts/,
          use: { ...devices['Desktop Chrome'], storageState: AUTH_STATE },
        }]
      : []),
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
        // A cold homepage compile on this repo is slow (CI/preview can be
        // slower still), so allow up to 10 minutes for the server to answer.
        timeout: 600_000,
      },
});
