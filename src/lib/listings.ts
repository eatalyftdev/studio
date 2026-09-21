/**
 * Listings server helpers (Phase 4).
 *
 * Publishing gates (ALL server-side): realtor doc exists, KYC VERIFIED
 * (kyc_profiles), enabled country/city, live-count cap per tier. Radius
 * search uses a lat/lng bounding box (no custom SQL needed); exact distance
 * is computed client-side. Contact details never leave in list payloads.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';

export class ListingError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'ListingError';
    this.code = code;
    this.status = status;
  }
}

export interface RealtorRecord {
  uid: string;
  role: string;
  status: string;
  phone: string | null;
  agencyName: string | null;
}

export async function requireRealtor(uid: string): Promise<RealtorRecord> {
  const db = getAdminFirestore();
  if (!db) throw new ListingError('DB_OFFLINE', 'Server not configured.', 503);
  const snap = await db.collection('realtors').doc(uid).get().catch(() => null);
  if (!snap?.exists) throw new ListingError('NOT_REALTOR', 'Realtor profile required.', 403);
  const d = snap.data()!;
  if (d.status && d.status !== 'active') throw new ListingError('REALTOR_SUSPENDED', 'Realtor account suspended.', 403);
  return { uid, role: String(d.role ?? 'realtor'), status: String(d.status ?? 'active'), phone: (d.phone as string) ?? null, agencyName: (d.agencyName as string) ?? null };
}

export async function kycTierOf(uid: string): Promise<{ status: string; tier: number }> {
  try {
    const { data } = await supabaseAdmin.from('kyc_profiles').select('status, tier').eq('user_id', uid).maybeSingle();
    const r = data as { status: string; tier: number } | null;
    return { status: r?.status ?? 'NOT_STARTED', tier: r?.tier ?? 0 };
  } catch {
    return { status: 'NOT_STARTED', tier: 0 };
  }
}

async function liveCapFor(tier: number): Promise<number> {
  try {
    const { data } = await supabaseAdmin.from('app_settings').select('value').eq('key', 'realtor_live_limits').maybeSingle();
    const v = (data as { value?: unknown } | null)?.value as Record<string, number> | undefined;
    const cap = v?.[String(tier)];
    if (Number.isInteger(cap)) return cap as number;
  } catch {
    // fall through
  }
  return tier >= 2 ? 50 : 5;
}

async function locationEnabled(country: string, cityId: string | null): Promise<void> {
  const { data: c } = await supabaseAdmin.from('countries').select('is_enabled').eq('code', country).maybeSingle();
  if (!c || (c as { is_enabled: boolean }).is_enabled !== true) {
    throw new ListingError('COUNTRY_DISABLED', 'Listing in this country is not enabled.', 422);
  }
  if (cityId) {
    const { data: city } = await supabaseAdmin.from('cities').select('is_enabled, country_code').eq('id', cityId).maybeSingle();
    const row = city as { is_enabled: boolean; country_code: string } | null;
    if (!row || row.is_enabled !== true || row.country_code !== country) {
      throw new ListingError('CITY_DISABLED', 'Listing in this city is not enabled.', 422);
    }
  }
}

/** Publishing gate — throws ListingError when publishing is not allowed. */
export async function checkPublish(uid: string, country: string, cityId: string | null): Promise<{ tier: number }> {
  await requireRealtor(uid);
  const { status, tier } = await kycTierOf(uid);
  if (status !== 'VERIFIED') {
    throw new ListingError('KYC_REQUIRED', 'Identity verification (VERIFIED) is required to publish listings.', 403);
  }
  await locationEnabled(country, cityId);
  const cap = await liveCapFor(tier);
  const { count } = await supabaseAdmin.from('listings').select('id', { count: 'exact', head: true }).eq('owner_uid', uid).eq('status', 'live');
  if ((count ?? 0) >= cap) {
    throw new ListingError('LISTING_CAP', `Tier ${tier} allows ${cap} live listings.`, 422);
  }
  return { tier };
}

/** Duplicate heuristic: same owner + city + price ±5% + similar title. */
export async function suspectedDuplicate(ownerUid: string, cityName: string, priceMinor: number, title: string): Promise<boolean> {
  try {
    const { data } = await supabaseAdmin
      .from('listings')
      .select('price_minor, title')
      .eq('owner_uid', ownerUid)
      .eq('city_name', cityName)
      .in('status', ['live', 'pending_review', 'flagged'])
      .limit(50);
    const rows = (data ?? []) as Array<{ price_minor: number; title: string }>;
    const lo = priceMinor * 0.95;
    const hi = priceMinor * 1.05;
    const words = new Set(title.toLowerCase().split(/\s+/).filter((w) => w.length > 3));
    return rows.some((r) => {
      if (r.price_minor < lo || r.price_minor > hi) return false;
      if (words.size === 0) return true;
      const other = r.title.toLowerCase();
      let overlap = 0;
      for (const w of words) if (other.includes(w)) overlap++;
      return overlap / words.size >= 0.5;
    });
  } catch {
    return false;
  }
}

/** Strip owner contact from public payloads (masked until first inquiry). */
export function publicListing<T extends Record<string, unknown>>(row: T): T {
  const { owner_uid: _o, ...rest } = row;
  void _o;
  return { ...rest, owner_uid: undefined } as unknown as T;
}

/** EWKT point literal for the geography column (lng/lat order). */
export function ewktPoint(lat: number, lng: number): string {
  return `SRID=4326;POINT(${lng} ${lat})`;
}

/** Bounding box (degrees) for a radius-km search. */
export function bbox(lat: number, lng: number, km: number): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
  const dLat = km / 110.574;
  const dLng = km / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}
