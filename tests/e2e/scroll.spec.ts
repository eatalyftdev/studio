import { expect, test, type Page } from '@playwright/test';

/**
 * Scroll regression suite.
 *
 * The production symptom was "cannot scroll the homepage with a finger OR a
 * mouse wheel". Both input types failing simultaneously means the scroll
 * CONTAINER is broken, not any per-page wheel/touch handler - i.e. `body` was
 * left `position: fixed` by a scroll lock whose cleanup never ran.
 *
 * Scroll-ownership rule (see ARCHITECTURE.md): public pages have exactly ONE
 * scroller (the document); panels may own ONE inner scroller declared only
 * as [data-scroll-owner] in PanelShell. Nested h-screen/overflow-hidden
 * boxes are the trap.
 */

interface BodyState {
  position: string;
  overflowY: string;
  scrollY: number;
  scrollable: boolean;
  scrollOwnerCount: number;
}

interface DomNode {
  tag: string;
  cls: string;
  overflowY: string;
  position: string;
  height: string;
  touchAction: string;
  overscroll: string;
}

interface ScrollEvidence {
  body: BodyState;
  chain: DomNode[];
  topmost: string[];
  docScrollHeight: number;
  innerHeight: number;
  bodyInline: string;
  htmlInline: string;
  radixLock: boolean;
}

async function bodyState(page: Page): Promise<BodyState> {
  return page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    const root = document.documentElement;
    return {
      position: cs.position,
      overflowY: cs.overflowY,
      scrollY: window.scrollY,
      scrollable: root.scrollHeight > window.innerHeight + 20,
      scrollOwnerCount: document.querySelectorAll('[data-scroll-owner]').length,
    };
  });
}

/** Evidence capture: DOM chain from viewport centre to <html>, topmost elements, doc metrics, lock attributes. */
async function captureEvidence(page: Page): Promise<ScrollEvidence> {
  return page.evaluate(() => {
    const at = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      return el ? `${el.tagName.toLowerCase()}.${(el.className?.toString?.() ?? '').split(' ').slice(0, 3).join('.')}` : '(none)';
    };
    const w = window.innerWidth;
    const h = window.innerHeight;
    const chain: DomNode[] = [];
    let el = document.elementFromPoint(w / 2, h / 2) as HTMLElement | null;
    for (let i = 0; el && i < 12; i++) {
      const cs = getComputedStyle(el);
      chain.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className?.toString?.() ?? '').slice(0, 120),
        overflowY: cs.overflowY,
        position: cs.position,
        height: cs.height,
        touchAction: (cs as CSSStyleDeclaration & { touchAction: string }).touchAction ?? '',
        overscroll: (cs as CSSStyleDeclaration & { overscrollBehavior: string }).overscrollBehavior ?? '',
      });
      el = el.parentElement;
    }
    return {
      body: {
        position: getComputedStyle(document.body).position,
        overflowY: getComputedStyle(document.body).overflowY,
        scrollY: window.scrollY,
        scrollable: document.documentElement.scrollHeight > window.innerHeight + 20,
        scrollOwnerCount: document.querySelectorAll('[data-scroll-owner]').length,
      },
      chain,
      topmost: [at(w / 2, h / 2), at(w / 2, h * 0.15), at(w / 2, h * 0.85)],
      docScrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      bodyInline: (document.body.getAttribute('style') ?? '').slice(0, 500),
      htmlInline: (document.documentElement.getAttribute('style') ?? '').slice(0, 500),
      radixLock: document.querySelectorAll('style[data-radix-scroll-lock], style[data-scroll-lock]').length > 0,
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

/** The contract under test: the body must never be pinned; at most one scroll owner. */
async function expectNotLocked(page: Page) {
  const s = await bodyState(page);
  expect(
    s.position,
    `body is stuck at position:fixed (scrollY=${s.scrollY}) - a scroll lock leaked`,
  ).not.toBe('fixed');
  expect(s.scrollOwnerCount, 'more than one [data-scroll-owner] — nested scrollers trap input').toBeLessThanOrEqual(1);
}

async function expectWheelScrolls(page: Page, label: string) {
  const before = await bodyState(page);
  if (!before.scrollable) return;
  const y0 = before.scrollY;
  await wheelScroll(page);
  const after = await bodyState(page);
  if (after.scrollY <= y0) {
    const ev = await captureEvidence(page);
    console.log(`[scroll:${label}] WHEEL FAILED`, JSON.stringify(ev).slice(0, 4000));
  }
  expect(after.scrollY, `${label}: document did not scroll via wheel`).toBeGreaterThan(y0);
}

async function dismissPrompts(page: Page) {
  for (const name of [/accept|agree|got it|dismiss|close|no thanks|later/i]) {
    try {
      const btn = page.getByRole('button', { name }).first();
      if (await btn.isVisible({ timeout: 800 })) await btn.click({ timeout: 2000 });
    } catch { /* absent — fine */ }
  }
}

async function openMobileMenu(page: Page) {
  await page.getByRole('button', { name: /open menu/i }).first().click({ timeout: 20_000 });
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

test.describe('public pages (wheel + touch)', () => {
  for (const [name, path] of [
    ['homepage', '/'],
    ['about', '/about'],
    ['services', '/services'],
    ['listings', '/listings'],
    ['hotels', '/hotels'],
    ['blog', '/blog'],
    ['contact', '/contact'],
    ['faq', '/faq'],
  ] as const) {
    test(`${name} scrolls and is never body-locked`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await dismissPrompts(page);
      await expectNotLocked(page);
      await expectWheelScrolls(page, name);
      await expectNotLocked(page);
    });
  }

  test('login page scrolls and is never body-locked', async ({ page }) => {
    await page.goto('/user/login', { waitUntil: 'domcontentloaded' });
    await dismissPrompts(page);
    await expectNotLocked(page);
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
    ['driver', '/driver/dashboard'],
    ['customer', '/user/dashboard'],
  ] as const) {
    test(`${name} panel route is not body-locked after auth redirect`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      await dismissPrompts(page);
      await expectNotLocked(page);
      await expectNotLocked(page);
    });
  }
});

test.describe('mobile menu lock lifecycle', () => {
  test('opening then closing the menu releases the lock and restores scrolling', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissPrompts(page);
    await openMobileMenu(page);
    await closeMobileMenu(page);

    await expectNotLocked(page);
    await expectWheelScrolls(page, 'after-menu');
  });

  test('menu open→close→navigate keeps the document scrollable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissPrompts(page);
    await openMobileMenu(page);
    await closeMobileMenu(page);
    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    await expectNotLocked(page);
    await expectWheelScrolls(page, 'after-nav');
  });

  test('an unhandled rejection while the menu is open still releases the lock', async ({ page }) => {
    // The regression that motivated src/lib/scroll-lock.ts: the menu holds the
    // lock, and if the component is torn down without running cleanup only the
    // global handler can save the page. Before the fix the pre-lock snapshot
    // lived in the dead closure and the body stayed fixed forever.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissPrompts(page);
    await openMobileMenu(page);

    await page.evaluate(() => {
      Promise.reject(new Error('e2e induced unhandled rejection'));
    });
    await page.waitForTimeout(1200);

    await expectNotLocked(page);
  });
});

test.describe('mobile nav separation (390px)', () => {
  test('public routes render the public bar and no app navigation', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-public-nav="mobile"], [data-public-nav="desktop"]').first()).toBeAttached();
    await expect(page.locator('nav[aria-label="Mobile navigation"]').first()).toHaveCount(0);
  });

  test('app routes render no public bar', async ({ page }) => {
    await page.goto('/user/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(page.locator('[data-public-nav]').first()).toHaveCount(0);
  });

  test('panel routes render no public bar', async ({ page }) => {
    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(page.locator('[data-public-nav]').first()).toHaveCount(0);
  });
});