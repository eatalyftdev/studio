/**
 * Shared activity mapping (dashboard Live Activity + /activity page).
 * Pure + tested. Amounts stay whole XAF; phone numbers are masked before
 * display (+237 677 *** 456).
 */

export type ActivityStatus = 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface ActivityViewItem {
  id: string;
  domain: 'bus' | 'hotel' | 'handyman' | 'nanny' | 'other';
  title: string;
  subtitle: string;
  amountXaf: number | null;
  credit: boolean;
  status: ActivityStatus;
  timestampMs: number;
  reference: string;
}

export function toWholeXaf(v: unknown): number {
  return Math.max(0, Math.floor(Number(v) || 0));
}

/** +237677123456 → +237 677 *** 456. Non-CM/short input passes through. */
export function maskPhone(phone: string | null | undefined): string {
  const d = String(phone ?? '').replace(/\D/g, '');
  const national = d.startsWith('237') && d.length > 9 ? d.slice(3) : d;
  if (national.length !== 9) return String(phone ?? '');
  return `+237 ${national.slice(0, 3)} *** ${national.slice(6)}`;
}

export function toActivityStatus(raw: string | undefined, tsMs: number): ActivityStatus {
  const s = String(raw || '').toLowerCase();
  if (/cancel|refund|fail/.test(s)) return 'CANCELLED';
  if (/active|progress|board|liv|upcoming|scheduled|confirmed|booked/.test(s)) return 'ACTIVE';
  if (/complete|success|deliver|paid|done/.test(s)) return 'COMPLETED';
  return tsMs > Date.now() ? 'UPCOMING' : 'COMPLETED';
}

/** Localized relative time (Intl only, no deps). */
export function relativeTime(tsMs: number, locale = 'en'): string {
  const diff = tsMs - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale.startsWith('fr') ? 'fr' : 'en', { numeric: 'auto' });
  const min = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  if (abs < hour) return rtf.format(Math.round(diff / min), 'minute');
  if (abs < day) return rtf.format(Math.round(diff / hour), 'hour');
  return rtf.format(Math.round(diff / day), 'day');
}

export interface RawActivity {
  id: string;
  type: string;
  title?: string;
  details?: string;
  serviceType?: string;
  subtitle?: string;
  amount?: number;
  status?: string;
  timestampMs: number;
  relatedId?: string;
}

const DOMAIN_OF: Record<string, ActivityViewItem['domain']> = {
  bus: 'bus',
  ticket: 'bus',
  hotel: 'hotel',
  handyman: 'handyman',
  nanny: 'nanny',
};

export function mapActivityItem(raw: RawActivity): ActivityViewItem {
  const domain = DOMAIN_OF[String(raw.type || '').toLowerCase()] ?? 'other';
  const credit = /credit|refund|topup|received/i.test(String(raw.type || ''));
  return {
    id: raw.id,
    domain,
    title: raw.title || raw.details || raw.serviceType || 'Activity',
    subtitle: raw.subtitle || raw.details || '',
    amountXaf: raw.amount === undefined || raw.amount === null ? null : toWholeXaf(raw.amount),
    credit,
    status: toActivityStatus(raw.status, raw.timestampMs),
    timestampMs: raw.timestampMs,
    reference: raw.relatedId || raw.id,
  };
}
