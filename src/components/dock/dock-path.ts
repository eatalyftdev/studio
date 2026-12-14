/**
 * Eatalyft floating dock: SVG path for a rounded bar with a circular "notch"
 * that follows the active tab (reference: curved bottom nav, image 3).
 *
 * Coordinate system: bar top edge is y = 0, the bar occupies y = 0..height.
 * Draw the path inside an <svg> whose viewBox starts at y = -overshoot so the
 * raised bubble is never clipped.
 *
 * Geometry (all px): the bubble (radius `bubbleR`) sits in a bowl of radius
 * `bubbleR + gap`; the bowl is joined to the straight top edge by two convex
 * fillets of radius `fillet`. Everything is solved in closed form, so the path
 * is smooth (G1) for ANY cx and can be animated by driving `cx` with a spring.
 */
export interface DockGeometry {
  width: number;       // dock width, e.g. 358
  height?: number;     // bar height, default 72
  radius?: number;     // corner radius, default 22
  bubbleR?: number;    // active bubble radius, default 23
  gap?: number;        // ring between bubble and bar, default 4
  depth?: number;      // how far the bowl dips below the top edge, default 23
  fillet?: number;     // shoulder radius, default 10
}

export function dockMetrics(g: DockGeometry) {
  const height = g.height ?? 72;
  const radius = g.radius ?? 22;
  const bubbleR = g.bubbleR ?? 23;
  const gap = g.gap ?? 4;
  const depth = g.depth ?? 23;
  const f = g.fillet ?? 10;
  const rb = bubbleR + gap;                 // bowl radius
  const cyb = depth - rb;                   // bowl centre y (<= 0 means above the top edge)
  const dx = Math.sqrt((rb + f) ** 2 - (f - cyb) ** 2); // half-width of the notch on the top edge
  return { width: g.width, height, radius, bubbleR, gap, depth, f, rb, cyb, dx,
           bubbleCy: cyb,                   // bubble centre y relative to the bar top
           minCx: radius + dx, maxCx: g.width - radius - dx };
}

export function dockPath(g: DockGeometry, cxRaw: number): { d: string; cx: number; bubbleCy: number } {
  const m = dockMetrics(g);
  const { width: W, height: H, radius: R, f, rb, cyb, dx } = m;
  const cx = Math.min(Math.max(cxRaw, m.minCx), m.maxCx);   // never collide with the corners
  // tangent points between fillet circles (centre (cx∓dx, f)) and the bowl circle (centre (cx, cyb))
  const k = rb / (rb + f);
  const tlx = cx + k * (-dx), tly = cyb + k * (f - cyb);
  const trx = cx + k * (dx),  try_ = tly;
  const n = (v: number) => +v.toFixed(2);
  const d = [
    `M${R} 0`,
    `H${n(cx - dx)}`,
    `A${f} ${f} 0 0 1 ${n(tlx)} ${n(tly)}`,          // left shoulder
    `A${rb} ${rb} 0 0 0 ${n(trx)} ${n(try_)}`,       // bowl (counter-clockwise)
    `A${f} ${f} 0 0 1 ${n(cx + dx)} 0`,              // right shoulder
    `H${W - R}`,
    `A${R} ${R} 0 0 1 ${W} ${R}`,
    `V${H - R}`,
    `A${R} ${R} 0 0 1 ${W - R} ${H}`,
    `H${R}`,
    `A${R} ${R} 0 0 1 0 ${H - R}`,
    `V${R}`,
    `A${R} ${R} 0 0 1 ${R} 0`,
    'Z',
  ].join(' ');
  return { d, cx, bubbleCy: m.bubbleCy };
}

/**
 * Centre x of tab i (0-based) for n equal tabs with horizontal padding padX.
 * When a raised center action is present (`centerGap > 0`), tabs are split
 * into left and right halves around the center spacer so they never overlap.
 */
export function tabCenter(i: number, n: number, width: number, padX = 28, centerGap = 0) {
  const inner = Math.max(120, width - padX * 2);
  if (centerGap <= 0 || n < 2) {
    return padX + (inner / Math.max(1, n)) * (i + 0.5);
  }
  const leftCount = Math.floor(n / 2);
  const rightCount = n - leftCount;
  const tabSlot = (inner - centerGap) / n;
  if (i < leftCount) {
    return padX + tabSlot * (i + 0.5);
  }
  const leftWidth = tabSlot * leftCount;
  return padX + leftWidth + centerGap + tabSlot * (i - leftCount + 0.5);
}
