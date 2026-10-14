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

/** Decode pdf-lib WinAnsi text for assertions (inflates Flate streams first). */
function pdfText(bytes: Uint8Array): string {
  const { inflateSync } = require('node:zlib') as typeof import('node:zlib');
  const buf = Buffer.from(bytes);
  const chunks: Buffer[] = [buf];
  // Inflate every FlateDecode content stream so text is searchable.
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
      try { chunks.push(inflateSync(slice)); } catch { /* not flate */ }
    }
    idx = end + 9;
  }
  const raw = Buffer.concat(chunks).toString('latin1');
  const parts: string[] = [];
  const hex = raw.match(/<([0-9A-Fa-f\s]+)>/g) || [];
  for (const h of hex) {
    const clean = h.replace(/[<>\s]/g, '');
    if (!clean || clean.length < 4 || clean.length % 2 !== 0) continue;
    let s = '';
    for (let i = 0; i < clean.length; i += 2) s += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
    parts.push(s);
  }
  const lit = raw.match(/\((?:\\.|[^\\()])*\)/g) || [];
  for (const l of lit) {
    parts.push(l.slice(1, -1).replace(/\\([\\()])/g, '$1').replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))));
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
