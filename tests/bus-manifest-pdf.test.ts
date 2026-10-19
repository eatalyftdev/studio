import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { buildManifest, type ManifestTicketInput } from '../src/lib/manifests/grouping';
import { buildManifestPdf, manifestFilename } from '../src/lib/manifests/pdf';

function ticket(id: string, over: Partial<ManifestTicketInput> = {}): ManifestTicketInput {
  return {
    id,
    seatNumber: '1A',
    customerName: 'Test Rider',
    customerPhone: '+237600000000',
    ticketCode: `T-${id}`,
    paymentMethod: 'mtn',
    amountXaf: 5000,
    paymentStatus: 'paid',
    ...over,
  };
}

/** Inflate every FlateDecode stream so font maps and text are readable. */
function inflateStreams(bytes: Uint8Array): string[] {
  const { inflateSync } = require('node:zlib') as typeof import('node:zlib');
  const buf = Buffer.from(bytes);
  const outs: string[] = [];
  let idx = 0;
  while (true) {
    const start = buf.indexOf('stream', idx);
    if (start === -1) break;
    let s = start + 6;
    if (buf[s] === 0x0d && buf[s + 1] === 0x0a) s += 2;
    else if (buf[s] === 0x0a) s += 1;
    const end = buf.indexOf('endstream', s);
    if (end === -1) break;
    const slice = buf.subarray(s, end);
    if (slice.length > 2 && slice[0] === 0x78) {
      try { outs.push(inflateSync(slice).toString('latin1')); } catch { /* not flate */ }
    }
    idx = end + 9;
  }
  return outs;
}

function parseCmap(cmap: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const blk of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const p of blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const uni = p[2].match(/.{4}/g)?.map((h) => parseInt(h, 16)) ?? [];
      map.set(parseInt(p[1], 16), String.fromCharCode(...uni));
    }
  }
  for (const blk of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const p of blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const a = parseInt(p[1], 16);
      const b = parseInt(p[2], 16);
      const base = parseInt(p[3], 16);
      for (let g = a; g <= b; g++) map.set(g, String.fromCharCode(base + (g - a)));
    }
  }
  return map;
}

/**
 * Decode PDF text. Poppins is embedded as a subset (glyph ids, not WinAnsi), so
 * text is only readable through each font's ToUnicode CMap. Font dictionaries
 * live in a compressed object stream; the content stream names fonts by a
 * `Poppins-<weight>-<n>` resource key, whose weight prefix selects the family
 * (`Poppins-Bold` / `Poppins-Regular`) and therefore the right CMap.
 */
function pdfText(bytes: Uint8Array): string {
  const { inflateSync } = require('node:zlib') as typeof import('node:zlib');
  const buf = Buffer.from(bytes);
  const raw = buf.toString('latin1');

  const objStreams = new Map<number, string>();
  const objRe = /(\d+)\s+0\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = objRe.exec(raw))) {
    const sIdx = raw.indexOf('stream', m.index);
    const endObj = raw.indexOf('endobj', m.index);
    if (sIdx === -1 || (endObj !== -1 && sIdx > endObj)) continue;
    let s = sIdx + 6;
    if (raw[s] === '\r' && raw[s + 1] === '\n') s += 2;
    else if (raw[s] === '\n') s += 1;
    const e = raw.indexOf('endstream', s);
    if (e === -1) continue;
    const slice = buf.subarray(s, e);
    if (slice.length > 2 && slice[0] === 0x78) {
      try { objStreams.set(Number(m[1]), inflateSync(slice).toString('latin1')); } catch { /* not flate */ }
    } else {
      objStreams.set(Number(m[1]), slice.toString('latin1'));
    }
  }

  const cmapByFamily = new Map<string, Map<number, string>>();
  for (const stream of objStreams.values()) {
    if (!stream.includes('/BaseFont')) continue;
    for (const p of stream.matchAll(/\/BaseFont\s*\/([^\s/]+)[\s\S]*?\/ToUnicode\s+(\d+)\s+0\s+R/g)) {
      const cmap = objStreams.get(Number(p[2]));
      if (cmap) cmapByFamily.set(p[1].replace(/-\d+$/, ''), parseCmap(cmap));
    }
  }

  const parts: string[] = [];
  const tokenRe = /\/([A-Za-z0-9+\-]+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f\s]+)>|\((?:\\.|[^\\()])*\)\s*Tj/g;
  for (const stream of objStreams.values()) {
    if (!/BT[\s\S]*?ET/.test(stream)) continue;
    let family = '';
    let t: RegExpExecArray | null;
    while ((t = tokenRe.exec(stream))) {
      if (t[1]) { family = t[1].replace(/-\d+$/, ''); continue; }
      if (t[2] !== undefined) {
        const clean = t[2].replace(/\s/g, '');
        const map = cmapByFamily.get(family);
        let s = '';
        if (map) {
          for (let i = 0; i + 4 <= clean.length; i += 4) s += map.get(parseInt(clean.slice(i, i + 4), 16)) ?? '';
        } else {
          for (let i = 0; i + 2 <= clean.length; i += 2) s += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
        }
        parts.push(s);
      } else {
        const lit = t[0];
        const inner = lit.slice(lit.indexOf('(') + 1, lit.lastIndexOf(')'));
        parts.push(inner.replace(/\\([\\()])/g, '$1').replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))));
      }
    }
  }
  return parts.join('');
}

async function buildFor(tickets: ManifestTicketInput[], capacity: number) {
  const build = buildManifest(tickets, 'agency-1');
  const input = {
    build,
    agencyName: 'Transam Voyages',
    agencySlug: 'transam-voyages',
    tripRef: 'TRIP-1',
    origin: 'Douala',
    destination: 'Yaoundé',
    departure: 'Mon 12 Jan 2026, 08:00',
    busId: 'BUS-07',
    plate: 'LT-1234-CE',
    capacity,
    manifestId: '11111111-1111-1111-1111-111111111111',
    version: 1,
    hash: build.hash,
    generatedBy: 'manager-1 (manager)',
    generatedAt: '2026-01-12T08:00:00Z',
    verifyUrl: 'https://eatalyft.cm/verify/manifest/11111111-1111-1111-1111-111111111111',
    excludedCount: build.excludedCount,
  };
  const t0 = Date.now();
  const bytes = await buildManifestPdf(input);
  return { bytes, ms: Date.now() - t0, build };
}

test('full bus: names, totals, agency, Eatalyft present; multi-page; under 5s', async () => {
  const tickets: ManifestTicketInput[] = [];
  for (let i = 1; i <= 70; i++) {
    tickets.push(ticket(`t${i}`, {
      seatNumber: String(i),
      customerName: i === 3 ? 'François Ménard' : `Rider ${i}`,
      subAgentId: i % 2 ? 'sub-1' : undefined,
      subAgentName: i % 2 ? 'Sub One' : undefined,
      paymentMethod: i % 2 ? 'cash' : 'mtn',
    }));
  }
  const { bytes, ms, build } = await buildFor(tickets, 70);
  assert.ok(ms < 5000, `generation took ${ms}ms`);
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() > 1, 'a full bus spans several pages');
  assert.ok(inflateStreams(bytes).some((s) => s.includes('/BaseFont /Poppins')), 'Poppins font is embedded');
  const text = pdfText(bytes);
  for (const needle of ['TRANSAM VOYAGES', 'Eatalyft', 'Douala', 'BUS-07', '70', 'SUB ONE', 'nard', '350,000']) {
    assert.ok(text.includes(needle), `PDF text missing: ${needle}`);
  }
  assert.equal(build.totals.grand, 70 * 5000);
}, { timeout: 30_000 });

test('one-ticket trip renders on a single page', async () => {
  const { bytes } = await buildFor([ticket('solo', { customerName: 'Solo Rider' })], 30);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.ok(pdfText(bytes).includes('Solo Rider'));
}, { timeout: 30_000 });

test('empty trip renders a clear no-tickets page', async () => {
  const { bytes } = await buildFor([], 50);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  const text = pdfText(bytes);
  assert.ok(/no tickets|aucun billet/i.test(text), 'empty trip must say so');
}, { timeout: 30_000 });

test('filename shape is exact', () => {
  assert.equal(
    manifestFilename({ agencySlug: 'Transam Voyages', origin: 'Douala', destination: 'Yaoundé', dateISO: '2026-01-12', busId: 'BUS 07', version: 2 }),
    'manifest_transam-voyages_douala-yaound_2026-01-12_bus-07_v2.pdf',
  );
});
