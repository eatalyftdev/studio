/**
 * GET /api/listings — public browse (Phase 4).
 * Filters: kind, country, city, q (title ilike), lat/lng/km (bbox),
 * sort (newest|price_asc|price_desc|popular), limit. Status forced to live.
 * ?currency=XXX attaches approximate converted_minor via exchange_rates.
 * Owner contact never included (masked until first inquiry).
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { bbox, publicListing } from '@/lib/listings';
import { ListingError, checkPublish, ewktPoint, suspectedDuplicate } from '@/lib/listings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SORTS: Record<string, { field: string; descending: boolean }> = {
  newest: { field: 'created_at', descending: true },
  price_asc: { field: 'price_minor', descending: false },
  price_desc: { field: 'price_minor', descending: true },
  popular: { field: 'views', descending: true },
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 24), 1), 100);
  const sort = SORTS[p.get('sort') ?? 'newest'] ?? SORTS.newest;
  let ownerUid: string | null = null;
  if (p.get('mine') === '1') {
    const tokenResult = await verifyToken(request);
    if ('error' in tokenResult) return tokenResult.error;
    ownerUid = tokenResult.decoded.uid;
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  let q = db.collection('listings').orderBy(sort.field, sort.descending ? 'desc' : 'asc').limit(limit);
  if (ownerUid) {
    q = q.where('owner_uid', '==', ownerUid);
    const status = p.get('status');
    if (status) q = q.where('status', '==', status);
  } else {
    q = q.where('status', '==', 'live');
  }
  const kind = p.get('kind');
  if (kind) q = q.where('kind', '==', kind);
  const country = (p.get('country') || '').toUpperCase();
  if (country) q = q.where('country_code', '==', country);
  const city = p.get('city');
  if (city) q = q.where('city_id', '==', city);
  const qStr = p.get('q')?.trim();
  if (qStr) q = q.where('title', '>=', qStr.slice(0, 60)).where('title', '<=', qStr.slice(0, 60) + '\uffff');

  const lat = Number(p.get('lat'));
  const lng = Number(p.get('lng'));
  const km = Math.min(Math.max(Number(p.get('km') ?? 25), 1), 200);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const b = bbox(lat, lng, km);
    q = q.where('lat', '>=', b.minLat).where('lat', '<=', b.maxLat).where('lng', '>=', b.minLng).where('lng', '<=', b.maxLng);
  }

  const snap = await q.get();
  let items = snap.docs.map((d) => {
    const r = { id: d.id, ...d.data() } as Record<string, unknown>;
    const { geog: _g, ...rest } = r;
    void _g;
    return ownerUid ? rest : publicListing(rest);
  });

  const target = (p.get('currency') || '').toUpperCase();
  if (target && items.length > 0) {
    try {
      const pairs = [...new Set(items.map((i) => String(i.currency)))];
      const ratesSnap = await db.collection('exchange_rates')
        .where('base_code', 'in', pairs.slice(0, 10))
        .where('quote_code', '==', target)
        .get();
      const map = new Map<string, number>();
      ratesSnap.docs.forEach((d) => {
        const r = d.data() as { base_code: string; quote_code: string; rate: number };
        map.set(r.base_code, Number(r.rate));
      });
      items = items.map((i) => {
        const rate = map.get(String(i.currency));
        if (!rate || String(i.currency) === target) return i;
        return { ...i, converted_minor: Math.round(Number(i.price_minor) * rate), converted_currency: target, approximate: true };
      });
    } catch {
      // conversion unavailable — originals still served
    }
  }
  return NextResponse.json({ items });
}

const PhotoSchema = z.object({
  url: z.string().url().max(500),
  order: z.number().int().min(0).max(40),
  caption: z.string().max(140).optional(),
  alt: z.string().max(140).optional(),
});
const DocSchema = z.object({ url: z.string().url().max(500), label: z.string().max(80) });

const CreateSchema = z.object({
  kind: z.enum(['rent', 'sale', 'wanted', 'hotel', 'other']),
  category: z.string().min(1).max(40).optional(),
  title: z.string().trim().min(8).max(120),
  description: z.string().max(5000).optional(),
  priceMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  currency: z.string().length(3),
  countryCode: z.string().length(2),
  cityId: z.string().uuid().optional(),
  cityName: z.string().min(2).max(80),
  neighborhood: z.string().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  amenities: z.array(z.string().max(40)).max(40).optional(),
  photos: z.array(PhotoSchema).max(40).optional(),
  documents: z.array(DocSchema).max(10).optional(),
  availability: z.record(z.string(), z.unknown()).optional(),
  draft: z.boolean().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = CreateSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;

  try {
    const country = b.countryCode.toUpperCase();
    await checkPublish(uid, country, b.cityId ?? null);
    const dupe = await suspectedDuplicate(uid, b.cityName, b.priceMinor, b.title);
    const status = b.draft ? 'draft' : dupe ? 'flagged' : 'pending_review';
    const row = {
      owner_uid: uid,
      kind: b.kind,
      category: b.category ?? 'general',
      status,
      title: b.title,
      description: b.description ?? '',
      price_minor: b.priceMinor,
      currency: b.currency.toUpperCase(),
      country_code: country,
      city_id: b.cityId ?? null,
      city_name: b.cityName,
      neighborhood: b.neighborhood ?? '',
      lat: b.lat ?? null,
      lng: b.lng ?? null,
      amenities: b.amenities ?? [],
      photos: (b.photos ?? []).sort((x, y) => x.order - y.order),
      documents: b.documents ?? [],
      availability: b.availability ?? {},
      rejection_reason: dupe && !b.draft ? 'auto-flag: suspected duplicate' : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const newRef = db.collection('listings').doc();
    await newRef.set(row);
    if (status === 'pending_review' || status === 'flagged') {
      runInBackground(async () => {
        const m = await import('@/lib/notify/listing-workflow');
        await m.emitListingEvent({ listingId: newRef.id, event: 'listing.submitted' });
      }, 'listings/create:notify');
    }
    return NextResponse.json({ success: true, id: newRef.id, status });
  } catch (err) {
    if (err instanceof ListingError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'CREATE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
