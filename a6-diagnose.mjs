import { chromium, devices } from '@playwright/test';

/**
 * A6 diagnostic: reproduce the scroll bug against the LIVE site and capture
 * the hit-test chain from the viewport centre up to <html>.
 *
 * Output is evidence only - it never modifies anything.
 */

const BASE = process.env.TARGET_URL || 'https://eatalyft.cm';

const PAGES = [
  ['homepage', '/'],
  ['login', '/user/login'],
  ['admin', '/admin'],
];

async function probe(ctx, name, path) {
  const page = await ctx.newPage();
  const out = { name, path, errors: [] };
  page.on('pageerror', (e) => out.errors.push(String(e).split('\n')[0].slice(0, 160)));

  try {
    const resp = await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
    out.http = resp ? resp.status() : null;
    await page.waitForTimeout(3500);

    out.url = page.url();
    out.title = (await page.title()).slice(0, 70);

    // --- document-level state -------------------------------------------------
    out.state = await page.evaluate(() => {
      const de = document.documentElement;
      const b = document.body;
      const cs = getComputedStyle(b);
      const ds = getComputedStyle(de);
      return {
        bodyPosition: cs.position,
        bodyOverflow: cs.overflow + '/' + cs.overflowY,
        bodyTouchAction: cs.touchAction,
        bodyTop: b.style.top || '(none)',
        bodyWidth: b.style.width || '(none)',
        htmlOverflow: ds.overflow + '/' + ds.overflowY,
        htmlHeight: ds.height,
        scrollHeight: de.scrollHeight,
        innerHeight: window.innerHeight,
        clientHeight: de.clientHeight,
        scrollY: window.scrollY,
        canScrollY: de.scrollHeight - window.innerHeight,
        scrollingElement: document.scrollingElement === de ? 'html' : document.scrollingElement === b ? 'body' : 'other',
        lockedAttr: document.body.hasAttribute('data-scroll-locked'),
        htmlOverflowHiddenClass: de.classList.contains('overflow-hidden'),
        radixStyle: !!document.querySelector('style[data-radix-scroll-lock]'),
        maxTouchPoints: navigator.maxTouchPoints,
      };
    });

    // --- hit-test chain from viewport centre to <html> ------------------------
    out.chain = await page.evaluate(() => {
      const x = Math.round(window.innerWidth / 2);
      const y = Math.round(window.innerHeight / 2);
      const seen = new Set();
      const describe = (el) => {
        if (!el) return null;
        if (seen.has(el)) return null;
        seen.add(el);
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          cls: (typeof el.className === 'string' ? el.className : '').slice(0, 90),
          position: cs.position,
          overflow: cs.overflow,
          overflowY: cs.overflowY,
          cssHeight: cs.height,
          clientH: el.clientHeight,
          scrollH: el.scrollHeight,
          touchAction: cs.touchAction,
          transform: cs.transform === 'none' ? 'none' : cs.transform.slice(0, 60),
          zIndex: cs.zIndex,
        };
      };

      const chain = [];
      for (const el of document.elementsFromPoint(x, y)) chain.push(describe(el));

      // html/body are the roots of the scroll and must always be appended even
      // if the hit test stopped at a child.
      chain.push(describe(document.body));
      chain.push(describe(document.documentElement));
      return { x, y, chain };
    });

    // --- actual input attempts -----------------------------------------------
    out.before = out.state.scrollY;

    // wheel
    await page.mouse.move(15, 15);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(900);
    out.afterWheel = await page.evaluate(() => window.scrollY);

    // touch (CDP - Playwright's touchscreen only taps)
    try {
      const cdp = await page.context().newCDPSession(page);
      const sx = 180;
      const sy = 420;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - (700 / 8) * i }] });
        await page.waitForTimeout(25);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(900);
      out.afterTouch = await page.evaluate(() => window.scrollY);
      await cdp.detach();
    } catch (e) {
      out.afterTouch = 'cdp-error: ' + String(e).split('\n')[0].slice(0, 80);
    }

    out.wheelMoved = out.afterWheel > out.before;
    out.touchMoved = typeof out.afterTouch === 'number' && out.afterTouch > out.before;
  } catch (e) {
    out.fatal = String(e).split('\n')[0].slice(0, 200);
  }
  await page.close();
  return out;
}

const widths = (process.env.WIDTHS || '390')
  .split(',')
  .map((s) => parseInt(s.trim(), 10))
  .filter((n) => Number.isFinite(n));

for (const width of widths) {
  const isMobile = width < 1024;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width, height: isMobile ? 844 : 900 },
    hasTouch: isMobile,
    isMobile,
    deviceScaleFactor: 2,
    userAgent: isMobile ? devices['Pixel 5'].userAgent : undefined,
  });

  console.log(`\n================ TARGET ${BASE} @ ${width}px ================`);
  for (const [name, path] of PAGES) {
    const r = await probe(ctx, name, path);
    console.log(`\n--- ${name} (${path}) http=${r.http ?? 'n/a'} url=${r.url ?? ''}`);
    if (r.fatal) { console.log('  FATAL', r.fatal); continue; }
    if (r.errors.length) console.log('  pageerrors:', JSON.stringify(r.errors));
    const s = r.state;
    console.log(`  body: position=${s.bodyPosition} top="${s.bodyTop}" overflow=${s.bodyOverflow} touchAction=${s.bodyTouchAction} width="${s.bodyWidth}"`);
    console.log(`  html: overflow=${s.htmlOverflow} height=${s.htmlHeight} scrollH=${s.scrollHeight} clientH=${s.clientHeight} innerH=${s.innerHeight} canScrollY=${s.canScrollY}`);
    console.log(`  lock: data-scroll-locked=${s.lockedAttr} html.overflow-hidden-class=${s.htmlOverflowHiddenClass} radix-style=${s.radixStyle} scrollingElement=${s.scrollingElement}`);
    console.log(`  input: scrollY ${r.before} -> wheel ${r.afterWheel} (${r.wheelMoved ? 'MOVED' : 'NO MOVE'}) -> touch ${r.afterTouch} (${r.touchMoved ? 'MOVED' : 'NO MOVE'})`);
    console.log(`  hit-test @ (${r.chain.x},${r.chain.y}) — top element = <${r.chain.chain[0]?.tag}${r.chain.chain[0]?.id ? '#' + r.chain.chain[0].id : ''}>`);
    for (const c of r.chain.chain) {
      if (!c) continue;
      console.log(
        `    <${c.tag}${c.id ? '#' + c.id : ''}> pos=${c.position} overflow=${c.overflow}/${c.overflowY} ` +
          `cssH=${c.cssHeight} clientH=${c.clientH} scrollH=${c.scrollH} touchAction=${c.touchAction} z=${c.zIndex}` +
          (c.cls ? ` cls="${c.cls}"` : ''),
      );
    }
  }
  await ctx.close();
  await browser.close();
}
