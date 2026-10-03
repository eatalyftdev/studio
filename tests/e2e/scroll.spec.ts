import { expect, test, type Page } from '@playwright/test';

/**
 * Scroll regression suite.
 *
 * The production symptom was "cannot scroll the homepage with a finger OR a
 * mouse wheel". Both input types failing simultaneously means the scroll
 * CONTAINER is broken, not any per-page wheel/touch handler - i.e. `body` was
 * left `position: fixed` by a scroll lock whose cleanup never ran.
 *
 * The single body scroll-lock in this codebase is
 *   src/components/nav/mobile-nav-drawer.tsx:47 -> useLockBodyScroll(open)
 * which reaches src/lib/scroll-lock.ts. Everything here targets that fact.
 */

interface BodyState {
  position: string;
  scrollY: number;
  scrollable: boolean;
}

async function bodyState(page: Page): Promise<BodyState> {
  return page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    const root = document.documentElement;
    return {
      position: cs.position,
      scrollY: window.scrollY,
      scrollable: root.scrollHeight > window.innerHeight + 20,
    };
  });
}

/** Real wheel input. The page must be hovered or Chromium ignores it. */
async function wheelScroll(page: Page, deltaY = 600): Promise<void> {
  await page.mouse.move(15, 15);
  await page.mouse.wheel(0, deltaY);
  await page.waitForTimeout(500);
}

/**
 * Real finger input via CDP. Playwright's touchscreen API only taps, so a
 * genuine swipe has to be dispatched as touchStart/touchMove/touchEnd.
 */
async function touchScroll(page: Page, deltaY = 600): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const x = 180;
  const startY = 420;
  const steps = 8;

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: startY }],
  });

  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: startY - (deltaY / steps) * i }],
    });
    await page.waitForTimeout(25);
  }

  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(700);
  await cdp.detach();
}

/** Uses a finger on touch-capable contexts, the wheel otherwise. */
async function scrollWith(page: Page, deltaY = 600): Promise<BodyState> {
  const hasTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (hasTouch) await touchScroll(page, deltaY);
  else await wheelScroll(page, deltaY);
  return bodyState(page);
}

/** The contract under test: the body must never be pinned. */
async function expectNotLocked(page: Page) {
  const s = await bodyState(page);
  expect(
    s.position,
    `body is stuck at position:fixed (scrollY=${s.scrollY}) - a scroll lock leaked`,
  ).not.toBe('fixed');
}

async function openMobileMenu(page: Page) {
  await page.getByRole('button', { name: /^Menu$/i }).first().click({ timeout: 20_000 });
  await page.waitForTimeout(700);
  // Confirm the lock really engaged, otherwise every "unlock" assertion below
  // would pass vacuously.
  expect(
    (await bodyState(page)).position,
    'opening the mobile menu did not lock the body - the mechanism changed and this test no longer proves anything',
  ).toBe('fixed');
}

async function closeMobileMenu(page: Page) {
  await page.getByRole('button', { name: /close menu/i }).first().click();
  await page.waitForTimeout(700);
}

test.describe('public pages', () => {
  test('homepage scrolls and is never body-locked', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expectNotLocked(page);

    const before = await bodyState(page);
    expect(before.scrollable, 'homepage is not taller than the viewport; test is meaningless').toBe(true);

    const after = await scrollWith(page);
    expect(after.scrollY, 'document did not scroll at all').toBeGreaterThan(0);
    await expectNotLocked(page);
  });

  test('listing page scrolls and is never body-locked', async ({ page }) => {
    await page.goto('/listings', { waitUntil: 'domcontentloaded' });
    await expectNotLocked(page);
    if ((await bodyState(page)).scrollable) {
      expect((await scrollWith(page)).scrollY).toBeGreaterThan(0);
    }
    await expectNotLocked(page);
  });

  test('login page scrolls and is never body-locked', async ({ page }) => {
    await page.goto('/user/login', { waitUntil: 'domcontentloaded' });
    await expectNotLocked(page);
    if ((await bodyState(page)).scrollable) {
      expect((await scrollWith(page)).scrollY).toBeGreaterThan(0);
    }
    await expectNotLocked(page);
  });
});

test.describe('panel routes (unauthenticated)', () => {
  // These redirect to a role login when signed out. What matters is that the
  // redirect itself cannot leave the body pinned.
  for (const [name, path] of [
    ['admin', '/admin'],
    ['agency', '/agency'],
    ['vendor', '/vendor/dashboard'],
    ['customer', '/user/dashboard'],
  ] as const) {
    test(`${name} panel route is not body-locked after auth redirect`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      await expectNotLocked(page);
      if ((await bodyState(page)).scrollable) {
        expect((await scrollWith(page)).scrollY).toBeGreaterThan(0);
      }
      await expectNotLocked(page);
    });
  }
});

test.describe('mobile menu lock lifecycle', () => {
  test('opening then closing the menu releases the lock and restores scrolling', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await openMobileMenu(page);
    await closeMobileMenu(page);

    await expectNotLocked(page);
    expect((await scrollWith(page)).scrollY, 'cannot scroll after dismissing the menu').toBeGreaterThan(0);
  });

  test('an unhandled rejection while the menu is open still releases the lock', async ({ page }) => {
    // The regression that motivated src/lib/scroll-lock.ts: the menu holds the
    // lock, and if the component is torn down without running cleanup only the
    // global handler can save the page. Before the fix the pre-lock snapshot
    // lived in the dead closure and the body stayed fixed forever.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await openMobileMenu(page);

    await page.evaluate(() => {
      Promise.reject(new Error('e2e induced unhandled rejection'));
    });
    await page.waitForTimeout(1200);

    await expectNotLocked(page);
    expect((await scrollWith(page)).scrollY, 'cannot scroll after an unhandled rejection').toBeGreaterThan(0);
  });
});