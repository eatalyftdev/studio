import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch();
for (let i = 1; i <= 4; i++) {
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent:devices['Pixel 5'].userAgent });
  const page = await ctx.newPage();
  await page.goto('https://eatalyft.cm/', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(5000);
  const s1 = await page.evaluate(() => {
    const dlg = document.querySelector('[role="alertdialog"]');
    const cs = dlg ? getComputedStyle(dlg) : null;
    return {
      locked: document.body.hasAttribute('data-scroll-locked'),
      bodyOverflow: getComputedStyle(document.body).overflow,
      dialog: !!dlg,
      dataState: dlg ? dlg.getAttribute('data-state') : null,
      dialogOpacity: cs ? cs.opacity : null,
      dialogVis: cs ? cs.visibility : null,
      canScrollY: document.documentElement.scrollHeight - window.innerHeight,
      scrollY: window.scrollY,
    };
  });
  await page.mouse.move(15,15); await page.mouse.wheel(0,700); await page.waitForTimeout(700);
  const afterWheel = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  const s2 = await page.evaluate(() => ({ locked: document.body.hasAttribute('data-scroll-locked'), bodyOverflow: getComputedStyle(document.body).overflow }));
  await page.mouse.move(15,15); await page.mouse.wheel(0,700); await page.waitForTimeout(700);
  const afterEscWheel = await page.evaluate(() => window.scrollY);
  console.log(`run${i}: before=${JSON.stringify(s1)} wheelBeforeEsc=${afterWheel} afterEsc=${JSON.stringify(s2)} wheelAfterEsc=${afterEscWheel}`);
  await ctx.close();
}
await browser.close();
