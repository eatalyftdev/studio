/**
 * Bus trip manifest — business rules (C1). PURE: no I/O, unit-tested.
 *
 * Inclusion: paid (wallet, MTN MoMo, Orange Money, card) OR issued at the
 * back office / counter by a sub-agent or manager and confirmed (cash).
 * Excluded: pending, failed, cancelled, refunded (counted for the preview).
 */
import { createHash } from 'node:crypto';

export type TicketSource = 'online' | 'back_office' | 'counter';

export interface ManifestTicketInput {
  id: string;
  seatNumber: string;
  customerName: string;
  customerPhone: string;
  ticketCode: string;
  paymentMethod: string;
  /** Whole XAF (totalCharge). */
  amountXaf: number;
  paymentStatus: string;
  bookingStatus?: string;
  status?: string;
  subAgentId?: string | null;
  subAgentName?: string | null;
  bookedBy?: string;
  bookedByRole?: string;
  stationName?: string;
  agencyId?: string;
}

export interface ManifestRow {
  ticketId: string;
  seat: string;
  name: string;
  phone: string;
  reference: string;
  method: string;
  amountXaf: number;
  soldByUserId: string | null;
  soldByName: string;
  source: TicketSource;
}

export interface ManifestGroup {
  key: string;
  title: string;
  station: string | null;
  tickets: ManifestRow[];
  subtotal: number;
}

export interface ManifestTotals {
  perAgent: Array<{ name: string; total: number }>;
  perMethod: Array<{ method: string; total: number }>;
  grand: number;
}

export interface ManifestBuild {
  groups: ManifestGroup[];
  totals: ManifestTotals;
  excludedCount: number;
  sold: number;
  hash: string;
}

const EXCLUDED_PAYMENT = new Set(['pending', 'failed']);
const EXCLUDED_STATE = new Set(['cancelled', 'refunded', 'failed']);

function isExcluded(t: ManifestTicketInput): boolean {
  if (EXCLUDED_PAYMENT.has(String(t.paymentStatus || '').toLowerCase())) return true;
  const state = String(t.bookingStatus || t.status || '').toLowerCase();
  if (EXCLUDED_STATE.has(state)) return true;
  return false;
}

/** paid online, or confirmed offline issue (sub-agent counter / back office). */
function isIncluded(t: ManifestTicketInput): boolean {
  if (isExcluded(t)) return false;
  if (String(t.paymentStatus || '').toLowerCase() === 'paid') return true;
  // Offline issue counts when a seller stands behind it (cash confirmed).
  return !!(t.subAgentId || t.bookedByRole === 'agency' || t.bookedByRole === 'agency_manager' || t.bookedByRole === 'admin');
}

function classifySource(t: ManifestTicketInput, agencyId: string): { source: TicketSource; soldByUserId: string | null; soldByName: string } {
  if (t.subAgentId) {
    return { source: 'counter', soldByUserId: t.subAgentId, soldByName: t.subAgentName || 'Counter agent' };
  }
  const role = String(t.bookedByRole || '');
  if (role === 'agency' || role === 'agency_manager' || role === 'admin' || (t.bookedBy && agencyId && t.bookedBy === agencyId)) {
    return { source: 'back_office', soldByUserId: t.bookedBy || null, soldByName: 'Back office' };
  }
  return { source: 'online', soldByUserId: t.bookedBy || null, soldByName: 'Online' };
}

function seatRank(seat: string): number {
  const m = String(seat || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : 9999;
}

function wholeXaf(v: unknown): number {
  return Math.max(0, Math.floor(Number(v) || 0));
}

export function buildManifest(
  tickets: ManifestTicketInput[],
  agencyId: string,
): ManifestBuild {
  let excludedCount = 0;
  const byGroup = new Map<string, ManifestGroup>();

  for (const t of tickets) {
    if (!isIncluded(t)) {
      excludedCount += 1;
      continue;
    }
    const { source, soldByUserId, soldByName } = classifySource(t, agencyId);
    const station = t.stationName || null;
    const key = source === 'counter'
      ? `agent:${soldByUserId || soldByName}`
      : source === 'back_office' ? 'back_office' : 'online';
    const title = source === 'counter'
      ? (t.subAgentName || 'Counter agent')
      : source === 'back_office' ? 'Back office' : 'Online (Eatalyft app)';
    let group = byGroup.get(key);
    if (!group) {
      group = { key, title, station, tickets: [], subtotal: 0 };
      byGroup.set(key, group);
    }
    const amountXaf = wholeXaf(t.amountXaf);
    group.tickets.push({
      ticketId: t.id,
      seat: String(t.seatNumber || '—'),
      name: t.customerName || 'Anonymous',
      phone: t.customerPhone || '',
      reference: t.ticketCode || t.id,
      method: String(t.paymentMethod || 'cash'),
      amountXaf,
      soldByUserId,
      soldByName,
      source,
    });
    group.subtotal += amountXaf;
  }

  // Rows sorted by seat within each group; groups by name, Online + Back
  // office last.
  const groups = [...byGroup.values()].map((g) => ({
    ...g,
    tickets: g.tickets.sort((a, b) => seatRank(a.seat) - seatRank(b.seat)),
  })).sort((a, b) => {
    const rank = (g: ManifestGroup) => (g.key === 'online' ? 2 : g.key === 'back_office' ? 1 : 0);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.title.localeCompare(b.title);
  });

  const perAgent = new Map<string, number>();
  const perMethod = new Map<string, number>();
  let grand = 0;
  for (const g of groups) {
    for (const r of g.tickets) {
      perAgent.set(r.soldByName, (perAgent.get(r.soldByName) ?? 0) + r.amountXaf);
      perMethod.set(r.method, (perMethod.get(r.method) ?? 0) + r.amountXaf);
      grand += r.amountXaf;
    }
  }

  const canonical = JSON.stringify(groups.map((g) => [g.key, g.tickets.map((r) => [r.ticketId, r.seat, r.name, r.phone, r.reference, r.method, r.amountXaf, r.soldByUserId, r.soldByName, r.source])]));
  const hash = createHash('sha256').update(canonical, 'utf8').digest('hex');

  return {
    groups,
    totals: {
      perAgent: [...perAgent.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => a.name.localeCompare(b.name)),
      perMethod: [...perMethod.entries()].map(([method, total]) => ({ method, total })).sort((a, b) => a.method.localeCompare(b.method)),
      grand,
    },
    excludedCount,
    sold: groups.reduce((n, g) => n + g.tickets.length, 0),
    hash,
  };
}

/** Occupancy math (pure, tested). */
export function occupancy(sold: number, capacity: number): { free: number; pct: number } {
  const cap = Math.max(0, Math.floor(capacity));
  const s = Math.max(0, Math.floor(sold));
  const free = Math.max(0, cap - s);
  return { free, pct: cap > 0 ? Math.round((s / cap) * 100) : 0 };
}
