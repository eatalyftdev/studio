/**
 * Promo ads + feed visibility validation (Item 4). Pure + tested.
 * Ad destinations: internal paths or https URLs only. Schedules must be
 * ordered. Priorities are bounded integers.
 */

export const PACK_ART = [
  '/dashboard-assets/promo/promo-bus-banner.svg',
  '/dashboard-assets/promo/promo-hotel-banner.svg',
  '/dashboard-assets/promo/promo-generic-ad.svg',
];

export interface AdAudience {
  roles?: string[];
  countries?: string[];
  services?: string[];
}

export interface AdInput {
  headline: string;
  body: string;
  cta: string;
  destination: string;
  art: string;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  audience: AdAudience;
  isActive: boolean;
}

export function validateDestination(dest: string): string | null {
  const d = String(dest || '').trim();
  if (!d) return 'Destination is required.';
  if (d.startsWith('/')) {
    if (d.startsWith('//') || d.includes('\\') || /^\/\//.test(d)) return 'Internal path is malformed.';
    if (/^javascript:/i.test(d)) return 'Destination scheme not allowed.';
    return null;
  }
  let u: URL;
  try {
    u = new URL(d);
  } catch {
    return 'Destination must be an internal path or an https URL.';
  }
  if (u.protocol !== 'https:') return 'External destinations must use https.';
  return null;
}

export function validateSchedule(startsAt: string | null, endsAt: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  const s = startsAt ? new Date(startsAt).getTime() : null;
  const e = endsAt ? new Date(endsAt).getTime() : null;
  if ((s !== null && !Number.isFinite(s)) || (e !== null && !Number.isFinite(e))) {
    return 'Schedule dates are invalid.';
  }
  if (s !== null && e !== null && e <= s) return 'End date must be after start date.';
  return null;
}

export function validatePriority(priority: unknown): string | null {
  const n = Number(priority);
  if (!Number.isInteger(n) || n < 0 || n > 100) return 'Priority must be an integer 0–100.';
  return null;
}

export function validateArt(art: string): string | null {
  const a = String(art || '').trim();
  if (!a) return 'Artwork is required.';
  if (PACK_ART.includes(a)) return null;
  if (a.startsWith('/')) return null;
  try {
    const u = new URL(a);
    if (u.protocol === 'https:') return null;
  } catch { /* fall through */ }
  return 'Artwork must be pack art, an internal path or an https URL.';
}

export function validateAd(input: AdInput): string | null {
  if (!input.headline.trim()) return 'Headline is required.';
  if (!input.body.trim()) return 'Body is required.';
  if (!input.cta.trim()) return 'CTA label is required.';
  return (
    validateDestination(input.destination) ??
    validateArt(input.art) ??
    validateSchedule(input.startsAt, input.endsAt) ??
    validatePriority(input.priority)
  );
}

export function ctr(impressions: number, clicks: number): string {
  if (!impressions || impressions <= 0) return '—';
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}
