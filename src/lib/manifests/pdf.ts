/**
 * Trip manifest PDF (C6) — server-side, Vercel-serverless safe.
 *
 * `pdf-lib`, `@pdf-lib/fontkit` and `qrcode` are imported LAZILY inside
 * `buildManifestPdf`, so this module adds nothing to the eagerly-evaluated
 * server graph and stays out of unrelated routes. Poppins (WOFF, latin) is
 * embedded so the brand typeface and French accents render; if the font files
 * are missing the code falls back to Helvetica/Helvetica-Bold (WinAnsi) rather
 * than failing.
 *
 * A4, bilingual EN/FR labels, one table per seller group, header repeated
 * per page, no row splits, footer on every page with verification QR.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib';
import type { ManifestBuild } from './grouping';
import { initialsBadge, sniffImageType } from './logo';

type PdfLib = typeof import('pdf-lib');

const FONT_DIR = path.join(process.cwd(), 'src', 'app', 'fonts', 'poppins');

async function embedBrandFonts(
  doc: PDFDocument,
  deps: { fontkit: unknown; StandardFonts: PdfLib['StandardFonts'] },
): Promise<{ regular: PDFFont; bold: PDFFont }> {
  try {
    doc.registerFontkit(deps.fontkit as never);
    const [r, b] = await Promise.all([
      readFile(path.join(FONT_DIR, 'Poppins-400.woff')),
      readFile(path.join(FONT_DIR, 'Poppins-700.woff')),
    ]);
    const regular = await doc.embedFont(r, { subset: true });
    const bold = await doc.embedFont(b, { subset: true });
    return { regular, bold };
  } catch {
    const regular = await doc.embedFont(deps.StandardFonts.Helvetica);
    const bold = await doc.embedFont(deps.StandardFonts.HelveticaBold);
    return { regular, bold };
  }
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

export interface ManifestPdfInput {
  build: ManifestBuild;
  agencyName: string;
  /** PNG/JPEG logo bytes; when absent an initials badge is drawn instead. */
  agencyLogo?: Uint8Array | null;
  agencySlug: string;
  tripRef: string;
  origin: string;
  destination: string;
  departure: string; // formatted Africa/Douala string
  busId: string;
  plate: string;
  capacity: number;
  manifestId: string;
  version: number;
  hash: string;
  generatedBy: string;
  generatedAt: string;
  verifyUrl: string;
  excludedCount: number;
}

export function manifestFilename(input: {
  agencySlug: string; origin: string; destination: string; dateISO: string; busId: string; version: number;
}): string {
  const slug = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'na';
  return `manifest_${slug(input.agencySlug)}_${slug(input.origin)}-${slug(input.destination)}_${input.dateISO}_${slug(input.busId)}_v${input.version}.pdf`;
}

function winAnsi(s: string): string {
  return String(s ?? '')
    .replace(/[→⇒]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[…]/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrap(font: PDFFont, text: string, size: number, maxW: number): string[] {
  const words = winAnsi(text || '—').split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(trial, size) <= maxW || !cur) cur = trial;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

const COLS = [
  { key: 'seat', label: 'SEAT / SIÈGE', w: 52 },
  { key: 'name', label: 'TRAVELLER / VOYAGEUR', w: 150 },
  { key: 'phone', label: 'PHONE / TÉL', w: 96 },
  { key: 'ref', label: 'TICKET / BILLET', w: 84 },
  { key: 'method', label: 'METHOD / PAIEMENT', w: 70 },
  { key: 'amount', label: 'AMOUNT / MONTANT', w: 0 }, // flex remainder
] as const;

export async function buildManifestPdf(input: ManifestPdfInput): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const { default: QRCode } = await import('qrcode');

  const doc = await PDFDocument.create();
  const { regular: helv, bold: helvBold } = await embedBrandFonts(doc, { fontkit, StandardFonts });

  const MANIFEST_RED: RGB = rgb(0.863, 0.149, 0.149); // #DC2626
  const MANIFEST_INK: RGB = rgb(0.039, 0.039, 0.039); // #0A0A0A
  const GREY: RGB = rgb(0.42, 0.45, 0.5);
  const LIGHT_LINE: RGB = rgb(0.89, 0.9, 0.92);

  const sold = input.build.sold;
  const free = Math.max(0, input.capacity - sold);
  const pct = input.capacity > 0 ? Math.round((sold / input.capacity) * 100) : 0;

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;
  const pageCount = () => doc.getPageCount();

  const need = (h: number) => {
    if (y - h < MARGIN + 64) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
      drawTableHeader();
      return true;
    }
    return false;
  };

  function text(t: string, x: number, yy: number, size: number, font: PDFFont = helv, color: RGB = MANIFEST_INK) {
    page.drawText(winAnsi(t), { x, y: yy, size, font, color });
  }

  function rule(yy: number, color: RGB = MANIFEST_RED, thickness = 2) {
    page.drawLine({ start: { x: MARGIN, y: yy }, end: { x: PAGE_W - MARGIN, y: yy }, thickness, color });
  }

  function drawTableHeader() {
    let x = MARGIN;
    const rem = CONTENT_W - COLS.slice(0, 5).reduce((n, c) => n + c.w, 0);
    for (const c of COLS) {
      const w = c.key === 'amount' ? rem : c.w;
      page.drawText(c.label, { x, y, size: 7, font: helvBold, color: GREY });
      x += w;
    }
    y -= 12;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: LIGHT_LINE });
    y -= 6;
  }

  // ── Page-1 header (agency logo left, Eatalyft mark right) ──
  let nameX = MARGIN;
  if (input.agencyLogo && input.agencyLogo.byteLength > 0) {
    try {
      const kind = sniffImageType(input.agencyLogo);
      const img = kind === 'jpeg'
        ? await doc.embedJpg(input.agencyLogo)
        : await doc.embedPng(input.agencyLogo);
      const scale = Math.min(40 / img.width, 24 / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: MARGIN, y: y - 6 + (24 - h) / 2, width: w, height: h });
      nameX = MARGIN + w + 10;
    } catch { nameX = MARGIN; }
  }
  if (nameX === MARGIN) {
    const ini = initialsBadge(input.agencyName);
    page.drawRectangle({ x: MARGIN, y: y - 5, width: 26, height: 20, color: MANIFEST_RED });
    page.drawText(ini, {
      x: MARGIN + 13 - helvBold.widthOfTextAtSize(ini, 10) / 2,
      y: y, size: 10, font: helvBold, color: rgb(1, 1, 1),
    });
    nameX = MARGIN + 34;
  }
  text(input.agencyName.toUpperCase(), nameX, y, 13, helvBold);
  const eata = 'Eatalyft Bus System';
  text(eata, PAGE_W - MARGIN - helvBold.widthOfTextAtSize(eata, 9), y, 9, helvBold, MANIFEST_RED);
  y -= 16;
  rule(y);
  y -= 20;

  text('TRIP MANIFEST / MANIFESTE DE VOYAGE', MARGIN, y, 15, helvBold);
  y -= 18;

  // Trip block (two columns)
  const tripRows: Array<[string, string, string, string]> = [
    ['TRIP / VOYAGE', input.tripRef, 'ROUTE / TRAJET', `${input.origin} → ${input.destination}`],
    ['DEPARTURE / DÉPART', input.departure, 'BUS / BUS', `${input.busId}${input.plate !== '—' ? ` · ${input.plate}` : ''}`],
    ['CAPACITY / CAPACITÉ', `${input.capacity} seats`, 'VERSION', `v${input.version}`],
  ];
  for (const [l1, v1, l2, v2] of tripRows) {
    text(l1, MARGIN, y + 9, 7, helvBold, GREY);
    text(v1, MARGIN, y - 3, 10, helvBold);
    text(l2, MARGIN + CONTENT_W / 2, y + 9, 7, helvBold, GREY);
    text(v2, MARGIN + CONTENT_W / 2, y - 3, 10, helvBold);
    y -= 26;
  }
  y -= 4;

  // Summary block
  const summary: Array<[string, string]> = [
    ['SOLD / VENDUS', String(sold)],
    ['FREE / LIBRES', String(free)],
    ['OCCUPANCY / TAUX', `${pct}%`],
    ['GRAND TOTAL / TOTAL', `${input.build.totals.grand.toLocaleString('en-US')} XAF`],
  ];
  const cellW = CONTENT_W / summary.length;
  summary.forEach(([label, value], i) => {
    const x = MARGIN + i * cellW;
    text(label, x, y, 7, helvBold, GREY);
    text(value, x, y - 13, 11, helvBold, i === summary.length - 1 ? MANIFEST_RED : MANIFEST_INK);
  });
  y -= 32;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: LIGHT_LINE });
  y -= 14;

  // ── Group tables ──
  if (input.build.groups.length === 0) {
    text('No tickets on this trip / Aucun billet pour ce voyage.', MARGIN, y, 11, helv);
    y -= 20;
  }
  for (const g of input.build.groups) {
    need(44);
    const header = `${g.title.toUpperCase()}${g.station ? ` · ${g.station}` : ''}  —  ${g.tickets.length} ticket(s) · ${g.subtotal.toLocaleString('en-US')} XAF`;
    for (const line of wrap(helvBold, header, 10, CONTENT_W)) {
      need(16);
      text(line, MARGIN, y, 10, helvBold, MANIFEST_RED);
      y -= 14;
    }
    y -= 2;
    drawTableHeader();
    const rem = CONTENT_W - COLS.slice(0, 5).reduce((n, c) => n + c.w, 0);
    for (const r of g.tickets) {
      const cells = [r.seat, r.name, r.phone || '—', r.reference, r.method, `${r.amountXaf.toLocaleString('en-US')}`];
      const widths = [...COLS.slice(0, 5).map((c) => c.w - 6), rem - 6];
      const wrapped = cells.map((c, i) => wrap(i === 1 || i === 3 ? helv : helv, c, 9, widths[i]));
      const rowH = Math.max(...wrapped.map((w) => w.length)) * 12 + 8;
      need(rowH);
      const top = y;
      wrapped.forEach((lines, ci) => {
        const x = MARGIN + [...COLS.slice(0, 5).map((c) => c.w), rem].slice(0, ci).reduce((n, w) => n + w, 0) + (ci === 5 ? 0 : 0);
        lines.forEach((ln, li) => {
          text(ln, x, top - 8 - li * 12, 9, ci === 0 || ci === 5 ? helvBold : helv, ci === 5 ? MANIFEST_INK : MANIFEST_INK);
        });
      });
      y = top - rowH;
      page.drawLine({ start: { x: MARGIN, y: y + 2 }, end: { x: PAGE_W - MARGIN, y: y + 2 }, thickness: 0.5, color: LIGHT_LINE });
    }
    y -= 14;
  }

  // ── Footers (second pass: Page X of Y) ──
  const total = pageCount();
  const qrPng = await QRCode.toDataURL(input.verifyUrl, { width: 160, margin: 1 });
  const qrImage = await doc.embedPng(qrPng);
  for (let i = 0; i < total; i++) {
    const p = doc.getPage(i);
    const fy = MARGIN - 6;
    p.drawLine({ start: { x: MARGIN, y: fy + 26 }, end: { x: PAGE_W - MARGIN, y: fy + 26 }, thickness: 1, color: LIGHT_LINE });
    p.drawText(`Generated by ${input.generatedBy} · ${input.generatedAt}`, { x: MARGIN, y: fy + 12, size: 7, font: helv, color: GREY });
    p.drawText(`Manifest ${input.manifestId.slice(0, 8)} · v${input.version} · #${input.hash.slice(0, 8)}`, { x: MARGIN, y: fy + 2, size: 7, font: helv, color: GREY });
    const pg = `Page ${i + 1} of ${total}`;
    p.drawText(pg, { x: PAGE_W - MARGIN - helv.widthOfTextAtSize(pg, 7), y: fy + 12, size: 7, font: helvBold, color: MANIFEST_INK });
    p.drawText('Confidential: transport operations only', { x: PAGE_W - MARGIN - helv.widthOfTextAtSize('Confidential: transport operations only', 6), y: fy + 2, size: 6, font: helv, color: GREY });
    p.drawImage(qrImage, { x: PAGE_W - MARGIN - 44, y: fy + 22, width: 40, height: 40 });
  }

  return doc.save();
}
