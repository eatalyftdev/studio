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
import { supabaseAdmin } from '@/lib/supabase/admin';
import { bbox, publicListing } from '@/lib/listings';
import { ListingError, checkPublish, ewktPoint, suspectedDuplicate } from '@/lib/listings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SORTS: Record<string, { column: string; ascending: boolean }> = {
  newest: { column: 'created_at', ascending: false },
  price_asc: { column: 'price_minor', ascending: true },
  price_desc: { column: 'price_minor', ascending: false },
  popular: { column: 'views', ascending: false },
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
  // Owner scope (?mine=1): authenticated, all statuses, contact intact.
  let ownerUid: string | null = null;
  if (p.get('mine') === '1') {
    const tokenResult = await verifyToken(request);
    if ('error' in tokenResult) return tokenResult.error;
    ownerUid = tokenResult.decoded.uid;
  }
  try {
    let query = supabaseAdmin.from('listings').select('*').limit(limit)
      .order(sort.column, { ascending: sort.ascending });
    if (ownerUid) {
      query = query.eq('owner_uid', ownerUid);
      const status = p.get('status');
      if (status) query = query.eq('status', status);
    } else {
      query = query.eq('status', 'live');
    }
    const kind = p.get('kind');
    if (kind) query = query.eq('kind', kind);
    const country = (p.get('country') || '').toUpperCase();
    if (country) query = query.eq('country_code', country);
    const city = p.get('city');
    if (city) query = query.eq('city_id', city);
    const q = p.get('q')?.trim();
    if (q) query = query.ilike('title', `%${q.slice(0, 60)}%`);
    const lat = Number(p.get('lat'));
    const lng = Number(p.get('lng'));
    const km = Math.min(Math.max(Number(p.get('km') ?? 25), 1), 200);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const b = bbox(lat, lng, km);
      query = query.gte('lat', b.minLat).lte('lat', b.maxLat).gte('lng', b.minLng).lte('lng', b.maxLng);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    let items = ((data ?? []) as Array<Record<string, unknown>>).map((r) => {
      const { geog: _g, ...rest } = r;
      void _g;
      return ownerUid ? rest : publicListing(rest);
    });

    // Approximate display conversion (original currency always kept).
    const target = (p.get('currency') || '').toUpperCase();
    if (target && items.length > 0) {
      try {
        const pairs = [...new Set(items.map((i) => `${i.currency as string}`))];
        const { data: rates } = await supabaseAdmin.from('exchange_rates').select('base_code, quote_code, rate').in('base_code', pairs).eq('quote_code', target);
        const map = new Map(((rates ?? []) as Array<{ base_code: string; quote_code: string; rate: number }>).map((r) => [`${r.base_code}`, Number(r.rate)]));
        items = items.map((i) => {
          const rate = map.get(i.currency as string);
          if (!rate || i.currency === target) return i;
          return { ...i, converted_minor: Math.round(Number(i.price_minor) * rate), converted_currency: target, approximate: true };
        });
      } catch {
        // conversion unavailable — originals still served
      }
    }
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ error: 'LISTINGS_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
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

/**
 * POST /api/listings — create (draft or submit for review).
 * Gates: realtor doc, KYC VERIFIED, enabled country/city, live-count cap.
 * Suspected duplicates → `flagged`, else `pending_review` (or `draft`).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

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
      geog: b.lat !== undefined && b.lng !== undefined ? ewktPoint(b.lat, b.lng) : null,
      amenities: b.amenities ?? [],
      photos: (b.photos ?? []).sort((x, y) => x.order - y.order),
      documents: b.documents ?? [],
      availability: b.availability ?? {},
      rejection_reason: dupe && !b.draft ? 'auto-flag: suspected duplicate' : null,
    };
    const { data, error } = await supabaseAdmin.from('listings').insert(row).select('id').maybeSingle();
    if (error || !data) throw new Error(error?.message ?? 'Insert failed');
    // Unified notify: moderators (matrix roles) + owner confirmation. Drafts stay silent.
    if (status === 'pending_review' || status === 'flagged') {
      runInBackground(async () => {
        const m = await import('@/lib/notify/listing-workflow');
        await m.emitListingEvent({ listingId: (data as { id: string }).id, event: 'listing.submitted' });
      }, 'listings/create:notify');
    }
    return NextResponse.json({ success: true, id: (data as { id: string }).id, status });
  } catch (err) {
    if (err instanceof ListingError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'CREATE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
