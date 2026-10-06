import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent:devices['Pixel 5'].userAgent });
const page = await ctx.newPage();
await page.goto('https://eatalyft.cm/', { waitUntil:'domcontentloaded', timeout:60000 });

const sample = async (label) => {
  const s = await page.evaluate(() => {
    const dlg = document.querySelector('[role="alertdialog"]');
    if (!dlg) return { label: 'no-dialog', locked: document.body.hasAttribute('data-scroll-locked') };
    const cs = getComputedStyle(dlg);
    const anims = dlg.getAnimations().map(a => ({ name: a.animationName || a.constructor.name, state: a.playState, ct: Math.round(a.currentTime ?? -1) }));
    const bd = document.querySelector('.bg-black\\/80') || document.querySelector('[data-state]');
    const r = dlg.getBoundingClientRect();
    return { opacity: cs.opacity, visibility: cs.visibility, display: cs.display, dataState: dlg.getAttribute('data-state'),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      anims, locked: document.body.hasAttribute('data-scroll-locked'),
      parentOpacity: getComputedStyle(dlg.parentElement).opacity,
      topAtCentre: (document.elementsFromPoint(innerWidth/2, innerHeight/2)[0]||{}).tagName };
  });
  console.log(label.padEnd(10), JSON.stringify(s));
};

for (const t of [500, 1500, 3000, 6000, 9000]) { await page.waitForTimeout(t === 500 ? 500 : 1500); await sample('t~'+t+'ms'); }

await page.screenshot({ path: 'a6-shot-load.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(1500);
await page.screenshot({ path: 'a6-shot-dismissed.png' });
console.log('screenshots written');
await browser.close();
