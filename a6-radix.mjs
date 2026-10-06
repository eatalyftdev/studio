import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent:devices['Pixel 5'].userAgent });
const page = await ctx.newPage();
await page.goto('https://eatalyft.cm/', { waitUntil:'domcontentloaded', timeout:60000 });
await page.waitForTimeout(5000);
const r = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('[data-scroll-locked="true"], [data-scroll-lock]')) out.push(el.tagName);
  out.push(!!document.body.getAttribute('data-scroll-locked'));
  // check styles
  for (const s of document.querySelectorAll('style')) {
    if (/radix/.test(s.textContent||'')) { out.push('radix-style-found'); break; }
  }
  return out;
});
console.log(JSON.stringify(r));
await browser.close();
