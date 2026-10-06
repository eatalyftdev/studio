import { chromium, devices } from '@playwright/test';

const BASE = process.env.TARGET_URL || 'https://eatalyft.cm';
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  userAgent: devices['Pixel 5'].userAgent,
});
const page = await ctx.newPage();
await page.goto(BASE + (process.env.PATHNAME || '/'), { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(4000);

const info = await page.evaluate(() => {
  const out = { dialogs: [], bodyStyle: {}, scrollLocked: document.body.hasAttribute('data-scroll-locked') };
  out.bodyStyle = {
    overflow: getComputedStyle(document.body).overflow,
    overflowY: getComputedStyle(document.body).overflowY,
    position: getComputedStyle(document.body).position,
  };
  for (const el of document.querySelectorAll('[role="dialog"],[aria-modal="true"]')) {
    const cs = getComputedStyle(el);
    out.dialogs.push({
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      role: el.getAttribute('role'),
      ariaModal: el.getAttribute('aria-modal'),
      ariaLabel: el.getAttribute('aria-label'),
      ariaDescribedBy: el.getAttribute('aria-describedby'),
      dataState: el.getAttribute('data-state'),
      cls: (el.className || '').toString().slice(0, 140),
      display: cs.display,
      visibility: cs.visibility,
      opacity: cs.opacity,
      pointerEvents: cs.pointerEvents,
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300),
    });
  }
  // anything that looks like a consent / promo / install modal
  out.candidates = [];
  for (const el of document.querySelectorAll('div,section,aside')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 100 || r.height < 60) continue;
    out.candidates.push({
      cls: (el.className || '').toString().slice(0, 120),
      z: cs.zIndex,
      w: Math.round(r.width),
      h: Math.round(r.height),
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160),
    });
  }
  return out;
});

console.log('URL       :', page.url());
console.log('scrollLocked:', info.scrollLocked, '| body', JSON.stringify(info.bodyStyle));
console.log('\nDIALOGS (' + info.dialogs.length + '):');
for (const d of info.dialogs) {
  console.log(JSON.stringify(d, null, 2));
}
console.log('\nFIXED OVERLAY CANDIDATES (' + info.candidates.length + '):');
for (const c of info.candidates) console.log(JSON.stringify(c));

// Does the lock clear after a while? Re-sample.
await page.waitForTimeout(4000);
const later = await page.evaluate(() => ({
  locked: document.body.hasAttribute('data-scroll-locked'),
  overflow: getComputedStyle(document.body).overflow,
  scrollY: window.scrollY,
  canScrollY: document.documentElement.scrollHeight - window.innerHeight,
}));
console.log('\nAFTER +4s:', JSON.stringify(later));

// Try closing via Escape, then re-check.
await page.keyboard.press('Escape');
await page.waitForTimeout(1500);
const afterEsc = await page.evaluate(() => ({
  locked: document.body.hasAttribute('data-scroll-locked'),
  overflow: getComputedStyle(document.body).overflow,
}));
console.log('AFTER Escape:', JSON.stringify(afterEsc));

await browser.close();
