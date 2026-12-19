/**
 * Listings server helpers (Phase 4).
 *
 * Publishing gates (ALL server-side): realtor doc exists, KYC VERIFIED
 * (kyc_profiles), enabled country/city, live-count cap per tier. Radius
 * search uses a lat/lng bounding box (no custom SQL needed); exact distance
 * is computed client-side. Contact details never leave in list payloads.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';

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
    const db = getAdminFirestore();
    if (db) {
      const doc = await db.collection('kyc_profiles').doc(uid).get();
      if (doc.exists) {
        const d = doc.data() as { status: string; tier: number };
        return { status: d.status ?? 'NOT_STARTED', tier: d.tier ?? 0 };
      }
    }
  } catch {
    // fall through
  }
  return { status: 'NOT_STARTED', tier: 0 };
}

async function liveCapFor(tier: number): Promise<number> {
  try {
    const db = getAdminFirestore();
    if (db) {
      const doc = await db.collection('system').doc('app_settings').get();
      if (doc.exists) {
        const d = doc.data() as Record<string, unknown>;
        const v = d['realtor_live_limits'];
        if (v && typeof v === 'object') {
          const cap = (v as Record<string, number>)[String(tier)];
          if (Number.isInteger(cap)) return cap as number;
        }
      }
    }
  } catch {
    // fall through
  }
  return tier >= 2 ? 50 : 5;
}

async function locationEnabled(country: string, cityId: string | null): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;
  const cDoc = await db.collection('countries').doc(country).get();
  const c = cDoc.exists ? (cDoc.data() as { is_enabled: boolean }) : null;
  if (!c || c.is_enabled !== true) {
    throw new ListingError('COUNTRY_DISABLED', 'Listing in this country is not enabled.', 422);
  }
  if (cityId) {
    const cityDoc = await db.collection('cities').doc(cityId).get();
    const row = cityDoc.exists ? (cityDoc.data() as { is_enabled: boolean; country_code: string }) : null;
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
  const db = getAdminFirestore();
  if (db) {
    const snap = await db.collection('listings')
      .where('owner_uid', '==', uid)
      .where('status', '==', 'live')
      .count()
      .get();
    const count = snap.data().count;
    if (count >= cap) {
      throw new ListingError('LISTING_CAP', `Tier ${tier} allows ${cap} live listings.`, 422);
    }
  } else {
    if (0 >= cap) {
      throw new ListingError('LISTING_CAP', `Tier ${tier} allows ${cap} live listings.`, 422);
    }
  }
  return { tier };
}

/** Duplicate heuristic: same owner + city + price ±5% + similar title. */
export async function suspectedDuplicate(ownerUid: string, cityName: string, priceMinor: number, title: string): Promise<boolean> {
  try {
    const db = getAdminFirestore();
    if (!db) return false;
    const snap = await db.collection('listings')
      .where('owner_uid', '==', ownerUid)
      .where('city_name', '==', cityName)
      .where('status', 'in', ['live', 'pending_review', 'flagged'])
      .limit(50)
      .get();
    const rows = snap.docs.map((d) => d.data() as { price_minor: number; title: string });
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
