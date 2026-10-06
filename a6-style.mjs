import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent:devices['Pixel 5'].userAgent });
const page = await ctx.newPage();
await page.goto('https://eatalyft.cm/', { waitUntil:'domcontentloaded', timeout:60000 });
await page.waitForTimeout(4000);
const r = await page.evaluate(() => {
  const res = [];
  for (const el of document.querySelectorAll('div')) {
    if (!/Unlock Full Experience/.test(el.textContent||'')) continue;
    if (!(el.className||'').toString().includes('fixed')) continue;
    const cs = getComputedStyle(el);
    res.push({ cls:(el.className||'').toString(), display:cs.display, opacity:cs.opacity, visibility:cs.visibility, pointerEvents:cs.pointerEvents, zIndex:cs.zIndex, transform:cs.transform.slice(0,50), rect:JSON.stringify(el.getBoundingClientRect()), role:el.getAttribute('role'), aria:el.getAttribute('aria-modal') });
    break;
  }
  const x=Math.round(innerWidth/2), y=Math.round(innerHeight/2);
  return { res, top: document.elementsFromPoint(x,y).slice(0,4).map(e=>e.tagName.toLowerCase()+'.'+(e.className||'').toString().slice(0,60)), locked: document.body.hasAttribute('data-scroll-locked') };
});
console.log(JSON.stringify(r,null,2));
await browser.close();
