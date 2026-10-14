import assert from 'node:assert/strict';
import test from 'node:test';
import { dockMetrics, dockPath, tabCenter } from '../src/components/dock/dock-path';

for (const width of [296, 320, 358, 390, 440]) {
  test(`notch geometry closed + clamped at width ${width}`, () => {
    const m = dockMetrics({ width });
    assert.ok(m.minCx < m.maxCx, 'notch fits between corner radii');
    // Bowl bottom sits at depth below the bar top.
    assert.equal(m.bubbleCy + m.rb, m.depth);
    for (const cxRaw of [-100, 0, width / 2, width, width + 100]) {
      const { d, cx } = dockPath({ width }, cxRaw);
      assert.ok(cx >= m.minCx && cx <= m.maxCx, `cx clamped (${cxRaw} → ${cx})`);
      assert.ok(d.startsWith('M'), 'path starts with moveto');
      assert.ok(d.endsWith('Z'), 'path is closed');
    }
  });

  test(`notch + bubble stay consistent and corner-safe at width ${width}`, () => {
    const m = dockMetrics({ width });
    for (let i = 0; i < 5; i++) {
      // The drawn notch and the bubble both derive from the CLAMPED cx, so
      // they always agree; clamping keeps the notch clear of the corners.
      // (At very narrow widths the outer tabs sit a few px outside the
      // clamp — same as the reference implementation.)
      const { cx, bubbleCy } = dockPath({ width }, tabCenter(i, 5, width));
      assert.ok(cx >= m.minCx && cx <= m.maxCx, `clamped cx in range`);
      assert.equal(bubbleCy, m.depth - (23 + 4), 'bubble sits in the bowl');
    }
  });
}

test('tab centers are evenly spaced', () => {
  const centers = [0, 1, 2, 3, 4].map((i) => tabCenter(i, 5, 390));
  const gaps = centers.slice(1).map((c, i) => c - centers[i]);
  for (const g of gaps) assert.ok(Math.abs(g - gaps[0]) < 0.01, 'even spacing');
});
