import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * Underline contract (§4) — computed-style, three widths, screenshots.
 *
 * Rule (src/app/globals.css): a text underline belongs ONLY on inline prose
 * links — `p > a`, `.form-helper a`, `li > a.inline-link`. It must never appear
 * on cards, buttons, nav items or CTAs, in any state (default, hover, focus).
 * Tap highlight must be transparent; keyboard focus keeps a visible indicator.
 *
 * This spec is the executable form of that rule. If a card/CTA/nav link starts
 * underlining — including via a `hover:underline` utility — the assertion names
 * the offending element.
 */

const VIEWPORTS = [
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 900 },
];

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'service', path: '/services/bus-service' },
];

// Must match the selector group in globals.css exactly.
const INLINE_ALLOWED = 'p > a, .form-helper a, li > a.inline-link';

interface Violation {
  selector: string;
  text: string;
}

function describeEl(): string {
  // Runs in the browser.
  const el = document.activeElement as HTMLElement;
  return el ? el.tagName.toLowerCase() : '(none)';
}
void describeEl;

/** Every visible underline-bearing element that is NOT an allowed inline link. */
async function underlineViolations(page: Page): Promise<Violation[]> {
  return page.evaluate((allowed) => {
    const out: Array<{ selector: string; text: string }> = [];
    const els = Array.from(
      document.querySelectorAll<HTMLElement>('a, button, [role="button"], [role="link"]'),
    );
    for (const el of els) {
      const cs = getComputedStyle(el);
      if (!cs.textDecorationLine.includes('underline')) continue;
      if (el.matches(allowed)) continue;
      const cls = (el.className?.toString?.() ?? '').split(' ').slice(0, 4).join('.');
      out.push({
        selector: `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`,
        text: (el.textContent ?? '').trim().slice(0, 48),
      });
    }
    return out;
  }, INLINE_ALLOWED);
}

async function dismissBanners(page: Page): Promise<void> {
  for (const name of [/accept|agree|got it|dismiss|not now|later|close/i]) {
    try {
      const btn = page.getByRole('button', { name }).first();
      if (await btn.isVisible({ timeout: 500 })) await btn.click({ timeout: 1500 });
    } catch {
      /* absent */
    }
  }
}

for (const vp of VIEWPORTS) {
  for (const pg of PAGES) {
    test(`${pg.name} @ ${vp.name}: underline only on inline prose links`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(pg.path, { waitUntil: 'domcontentloaded' });
      await dismissBanners(page);
      await page.waitForTimeout(1200);

      // ── Guard: never pass vacuously on a blank / error-shell page ───────
      const guard = await page.evaluate(() => ({
        textLen: (document.body.innerText || '').trim().length,
        mains: document.querySelectorAll('main').length,
      }));
      expect(guard.textLen, 'page rendered no content (vacuous check)').toBeGreaterThan(300);
      expect(guard.mains, 'no <main> landmark rendered').toBeGreaterThan(0);

      // ── Default state ──────────────────────────────────────────────────
      const def = await underlineViolations(page);
      expect(def, `default-state underline violations:\n${def.map((v) => `  ${v.selector} "${v.text}"`).join('\n')}`).toEqual([]);

      // ── Hover state: hover each non-inline anchor, assert no underline ──
      const hoverViolations: Violation[] = [];
      const links = page.locator('a, button, [role="button"]');
      const n = Math.min(await links.count(), 40);
      for (let i = 0; i < n; i++) {
        const el = links.nth(i);
        try {
          if (!(await el.isVisible())) continue;
          const inline = await el.evaluate((node, allowed) => (node as HTMLElement).matches(allowed), INLINE_ALLOWED);
          if (inline) continue;
          await el.hover({ timeout: 700 });
          const hovered = await el.evaluate((node) => {
            const cs = getComputedStyle(node as HTMLElement);
            return cs.textDecorationLine.includes('underline');
          });
          if (hovered) {
            hoverViolations.push({
              selector: (await el.evaluate((node) => node.tagName.toLowerCase())) + ':hover',
              text: ((await el.textContent()) ?? '').trim().slice(0, 48),
            });
          }
        } catch {
          /* detached / covered — ignore */
        }
      }
      expect(
        hoverViolations,
        `hover-state underline violations:\n${hoverViolations.map((v) => `  ${v.selector} "${v.text}"`).join('\n')}`,
      ).toEqual([]);

      // ── Tap highlight must be transparent ──────────────────────────────
      const tap = await page.evaluate(() => getComputedStyle(document.body).webkitTapHighlightColor);
      expect(tap.replace(/\s/g, ''), 'tap highlight is not transparent').toMatch(/rgba\(0,0,0,0\)|transparent/);

      // ── Keyboard focus keeps an indicator ──────────────────────────────
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return { tag: 'none', outline: 0, shadow: 'none' };
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          outline: parseFloat(cs.outlineWidth || '0'),
          shadow: cs.boxShadow,
        };
      });
      expect(
        focus.outline > 0 || focus.shadow !== 'none',
        `focused <${focus.tag}> has no visible focus indicator (outline=${focus.outline}, shadow=${focus.shadow})`,
      ).toBe(true);

      // ── Screenshot (persistent evidence per project × width × page) ────
      const shotDir = path.resolve('tmp/underline');
      await fs.promises.mkdir(shotDir, { recursive: true });
      const shotPath = path.join(shotDir, `${testInfo.project.name}-${vp.name}-${pg.name}.png`);
      await page.screenshot({ path: shotPath, fullPage: true });
      await testInfo.attach(`${testInfo.project.name}-${vp.name}-${pg.name}`, { path: shotPath, contentType: 'image/png' });
    });
  }
}
