#!/usr/bin/env node
/**
 * Underline / focus visual test (§3).
 *
 * Cards, buttons, nav items and CTA anchors must NEVER render
 * `text-decoration-line: underline` in any state (hover/active/focus), nor
 * show a browser-default outline on pointer/touch interaction. Keyboard
 * `:focus-visible` must still produce a designed indicator.
 *
 * Fails on the first violation with file-grade detail (page, viewport,
 * selector, state, computed value).
 *
 * Usage: node scripts/visual-interaction.mjs [--base http://127.0.0.1:5000]
 * Requires a running server (production build preferred).
 */
import { chromium } from 'playwright';

const BASE = (process.argv.find((a) => a.startsWith('--base='))?.split('=')[1]
  ?? process.env.ROLE_WALK_BASE
  ?? 'http://127.0.0.1:5000');

const PAGES = ['/', '/services'];

const failures = [];
const fail = (page, viewport, sel, state, detail) =>
  failures.push({ page, viewport, sel, state, detail });

async function checkPage(browser, path, vp) {
  const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
  try {
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
  } catch (e) {
    fail(path, vp.name, '(page)', 'load', String(e).slice(0, 100));
    await page.close();
    return;
  }
  await page.waitForTimeout(2500);

  // Targets: every anchor-wrapped card/button/nav/CTA (not inline text links).
  const targets = await page.locator(
    'a[href^="/"]:visible, button:visible',
  ).all();

  for (const el of targets.slice(0, 40)) {
    let sel = '';
    try {
      const box = await el.boundingBox();
      if (!box || box.width < 4 || box.height < 4) continue;
      sel = await el.evaluate((n) => {
        const c = (n.className || '').toString().split(/\s+/).slice(0, 3).join('.');
        return `${n.tagName.toLowerCase()}${c ? '.' + c : ''}`;
      });
      const text = ((await el.textContent()) || '').trim().slice(0, 40);
      sel += ` "${text}"`;

      for (const state of ['hover', 'active', 'focus']) {
        if (state === 'hover') await el.hover({ timeout: 2000 });
        else if (state === 'active') {
          await el.hover({ timeout: 2000 });
          await page.mouse.down();
        } else {
          await el.focus({ timeout: 2000 });
        }
        await page.waitForTimeout(200);
        const cs = await el.evaluate((n) => {
          const s = getComputedStyle(n);
          return { td: s.textDecorationLine, ol: s.outlineStyle, olw: s.outlineWidth };
        });
        if (cs.td !== 'none') {
          fail(path, vp.name, sel, state, `text-decoration-line: ${cs.td}`);
        }
        // Pointer/touch states must not show an outline; keyboard focus must.
        if ((state === 'hover' || state === 'active') && cs.ol !== 'none' && cs.olw !== '0px') {
          fail(path, vp.name, sel, state, `outline on pointer interaction: ${cs.ol} ${cs.olw}`);
        }
        if (state === 'active') await page.mouse.up().catch(() => {});
      }
    } catch { /* detached — skip */ }
  }

  // Keyboard focus check: tab to the first CTA and confirm a VISIBLE indicator.
  try {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const n = document.activeElement;
      if (!n || n === document.body) return null;
      const s = getComputedStyle(n);
      const ring = s.getPropertyValue('--tw-ring-color') || s.boxShadow;
      return {
        tag: n.tagName,
        outline: s.outlineStyle,
        boxShadow: (ring || '').slice(0, 60),
      };
    });
    if (focused && focused.outline === 'none' && (!focused.boxShadow || focused.boxShadow === 'none')) {
      fail(path, vp.name, focused.tag, 'keyboard-focus', 'no visible focus indicator');
    }
  } catch { /* no tabbable content — skip */ }

  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  console.log(`visual interaction base=${BASE}\n`);
  for (const path of PAGES) {
    for (const vp of [{ name: 'mobile', w: 390, h: 812 }, { name: 'tablet', w: 768, h: 1024 }, { name: 'desktop', w: 1280, h: 900 }]) {
      await checkPage(browser, path, vp);
    }
  }
  await browser.close();

  for (const f of failures) {
    console.log(`FAIL  ${f.page}  [${f.viewport}/${f.state}]  ${f.sel}  :: ${f.detail}`);
  }
  console.log(`\nvisual interaction: ${failures.length === 0 ? 'all clean' : failures.length + ' violations'}`);
  process.exit(failures.length > 0 ? 1 : 0);
})();
