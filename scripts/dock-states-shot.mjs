/**
 * Review renders for docs/dashboard-redesign/: the five dock active states
 * at 360px, drawn by the REAL dockPath()/tabCenter() geometry (no mock).
 * Run: node scripts/dock-states-shot.mjs  (writes docs/dashboard-redesign/)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const outDir = path.join(root, 'docs', 'dashboard-redesign');

const { dockMetrics, dockPath, tabCenter } = await import('../src/components/dock/dock-path.ts');

const TABS = ['Home', 'Services', 'Wallet', 'Activity', 'Profile'];
const W = 360 - 24; // min(100vw - 24px, 440px) at 360px viewport
const H = 72;
const OVER = 30;
const BUBBLE_R = 23;

fs.mkdirSync(outDir, { recursive: true });

for (let i = 0; i < 5; i++) {
  const cx = tabCenter(i, 5, W);
  const { d, cx: ccx, bubbleCy } = dockPath({ width: W, height: H }, cx);
  const tabs = TABS.map((label, j) => {
    const x = tabCenter(j, 5, W);
    const active = j === i;
    return `<g>
      <circle cx="${x}" cy="${OVER + 30}" r="11" fill="${active ? 'none' : '#9AA0AE'}"/>
      <text x="${x}" y="${OVER + 56}" text-anchor="middle" font-family="system-ui" font-size="10" font-weight="${active ? '800' : '400'}" fill="${active ? '#0A0A0A' : '#6B7280'}">${label}</text>
    </g>`;
  }).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + OVER}" viewBox="0 ${-OVER} ${W} ${H + OVER}">
    <rect x="0" y="${-OVER}" width="${W}" height="${H + OVER}" fill="#EDEDF2"/>
    <path d="${d}" fill="#FFFFFF"/>
    <circle cx="${ccx}" cy="${bubbleCy}" r="${BUBBLE_R}" fill="#DC2626"/>
    ${tabs}
  </svg>`;
  fs.writeFileSync(path.join(outDir, `dock-state-${i}-${TABS[i].toLowerCase()}.svg`), svg);
  console.log(`wrote dock-state-${i}-${TABS[i].toLowerCase()}.svg (cx=${ccx.toFixed(1)})`);
}
const m = dockMetrics({ width: W });
console.log(`geometry: minCx=${m.minCx.toFixed(1)} maxCx=${m.maxCx.toFixed(1)} depth=${m.depth}`);
