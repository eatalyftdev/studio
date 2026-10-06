import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent:devices['Pixel 5'].userAgent });
const page = await ctx.newPage();
await page.goto('https://eatalyft.cm/', { waitUntil:'domcontentloaded', timeout:60000 });
await page.waitForTimeout(5000);

const dump = (t) => page.evaluate((t) => {
  const de = document.documentElement, b = document.body;
  return { t, locked: b.hasAttribute('data-scroll-locked'), bodyOverflow: getComputedStyle(b).overflow,
    htmlOverflowX: getComputedStyle(de).overflowX, htmlOverflowY: getComputedStyle(de).overflowY,
    htmlOverflow: getComputedStyle(de).overflow,
    scrollY: window.scrollY, docScrollTop: de.scrollTop, bodyScrollTop: b.scrollTop,
    scrollH: de.scrollHeight, innerH: innerHeight, canScroll: de.scrollHeight - innerHeight };
}, t);

console.log('initial   ', JSON.stringify(await dump('initial')));

// Dismiss the permission dialog if present
await page.keyboard.press('Escape');
await page.waitForTimeout(2000);
const st = await page.evaluate(() => ({ locked: document.body.hasAttribute('data-scroll-locked'), dialog: !!document.querySelector('[role="alertdialog"]') }));
console.log('after Esc ', JSON.stringify(st));

// wheel at viewport centre
await page.mouse.move(195, 600);
await page.mouse.wheel(0, 900);
await page.waitForTimeout(900);
console.log('wheel@ctr ', JSON.stringify(await dump('wheel')));

// keyboard PageDown / ArrowDown
await page.keyboard.press('PageDown'); await page.waitForTimeout(700);
console.log('PageDown  ', JSON.stringify(await dump('pagedown')));

// touch drag
const cdp = await page.context().newCDPSession(page);
await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:195,y:650}] });
for (let i=1;i<=10;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y:650-70*i}]}); await page.waitForTimeout(30); }
await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
await page.waitForTimeout(900);
console.log('touch     ', JSON.stringify(await dump('touch')));

// programmatic scroll - proves the document CAN move
const prog = await page.evaluate(() => { window.scrollTo(0, 600); return window.scrollY; });
console.log('scrollTo(0,600) ->', prog);

// what element sits at viewport centre and does it consume the wheel?
const hit = await page.evaluate(() => document.elementsFromPoint(195,600).slice(0,5).map(e=>e.tagName.toLowerCase()+'.'+(e.className||'').toString().slice(0,70)));
console.log('hit@center', JSON.stringify(hit));

// css overflow declarations on html/body
const rules = await page.evaluate(() => {
  const out = [];
  for (const sheet of document.styleSheets) {
    let rs; try { rs = sheet.cssRules; } catch { continue; }
    const walk = (list) => { for (const r of list) {
      if (r.cssRules) { walk(r.cssRules); continue; }
      if (!r.selectorText) continue;
      if (!/overflow/i.test(r.cssText)) continue;
      if (/(^|,|\s)(html|body|\*|:root)(,|\s|:|\{)/.test(r.selectorText) || /overflow-x-hidden/.test(r.cssText)) out.push(r.selectorText + ' {' + r.style.cssText + '}');
    } };
    walk(rs);
  }
  return out.slice(0, 25);
});
console.log('overflow rules:'); for (const r of rules) console.log('   ', r);
await browser.close();
