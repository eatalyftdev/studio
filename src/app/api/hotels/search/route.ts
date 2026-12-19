/**
 * GET /api/hotels/search — guest search (Phase 5, public).
 * Params: city?, country?, checkIn, checkOut, guests, stars?, minRating?,
 * type?, maxPrice?, amenities(comma), freeCancel?, sort, limit.
 * Returns properties with available-room summaries + from-price for the stay.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nightsBetween, priceRoom, type PricedRoom } from '@/lib/hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/search', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 24), 1), 60);
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

    let q = db.collection('hotel_properties').where('status', '==', 'live').limit(limit);
    const country = (p.get('country') || '').toUpperCase();
    if (country) q = q.where('country_code', '==', country);
    const city = p.get('city')?.trim();
    if (city) q = q.where('city_name', '>=', city.slice(0, 60)).where('city_name', '<=', city.slice(0, 60) + '\uffff');
    const type = p.get('type');
    if (type) q = q.where('property_type', '==', type);
    const stars = Number(p.get('stars') ?? 0);
    if (stars > 0) q = q.where('stars', '>=', Math.min(stars, 5));
    const minRating = Number(p.get('minRating') ?? 0);
    if (minRating > 0) q = q.where('rating', '>=', minRating);
    if (p.get('freeCancel') === '1') q = q.where('free_cancellation', '==', true);

    const propsSnap = await q.get();
    let properties = propsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;

    const amens = (p.get('amenities') || '').split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
    if (amens.length > 0) {
      properties = properties.filter((pr) => {
        const have = ((pr.amenities as string[]) ?? []).map((a) => String(a).toLowerCase());
        return amens.every((a) => have.includes(a));
      });
    }

    const checkIn = p.get('checkIn') || '';
    const checkOut = p.get('checkOut') || '';
    const guests = Math.min(Math.max(Number(p.get('guests') ?? 1), 1), 16);
    const maxPrice = Number(p.get('maxPrice') ?? 0);
    const withStay = checkIn && checkOut;
    let nights: string[] = [];
    if (withStay) {
      try {
        nights = nightsBetween(checkIn, checkOut);
      } catch {
        return NextResponse.json({ error: 'BAD_DATES' }, { status: 400 });
      }
    }

    const items: Array<Record<string, unknown>> = [];
    for (const pr of properties) {
      const roomsSnap = await db.collection('hotel_room_types').where('property_id', '==', pr.id).where('is_active', '==', true).where('capacity', '>=', guests).get();
      const priced: PricedRoom[] = [];
      for (const d of roomsSnap.docs) {
        const r = { id: d.id, ...d.data() } as Record<string, unknown>;
        if (!withStay) {
          priced.push({ room: r, subtotalMinor: Number(r.base_price_minor ?? 0), available: true, minStayOk: true, nightly: [] });
          continue;
        }
        priced.push(await priceRoom(r, nights));
      }
      const bookable = priced.filter((x) => x.available && x.minStayOk);
      if (withStay && bookable.length === 0) continue;
      const fromPrice = bookable.length > 0 ? Math.min(...bookable.map((x) => x.subtotalMinor)) : Number.MAX_SAFE_INTEGER;
      if (maxPrice > 0 && fromPrice > maxPrice) continue;
      const { ...pub } = pr;
      items.push({ ...pub, rooms: priced.map((x) => ({ ...(x.room as object), subtotalMinor: x.subtotalMinor, available: x.available })), fromPriceMinor: withStay ? fromPrice : null, nights: nights.length });
    }

    const sort = p.get('sort') || 'rating';
    if (sort === 'price_asc') items.sort((a, b) => Number(a.fromPriceMinor ?? 9e15) - Number(b.fromPriceMinor ?? 9e15));
    if (sort === 'price_desc') items.sort((a, b) => Number(b.fromPriceMinor ?? -1) - Number(a.fromPriceMinor ?? -1));
    return NextResponse.json({ items: items.slice(0, limit) });
  } catch (err) {
    return NextResponse.json({ error: 'SEARCH_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
