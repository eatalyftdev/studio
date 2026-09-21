/**
 * GET /api/hotels/[id] — property detail + rooms (+ dated rates when
 * checkIn/checkOut/guests given) + live reviews (Phase 5, public).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nightsBetween, priceRoom } from '@/lib/hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/detail', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const { id } = await ctx.params;

  const { data: prop } = await supabaseAdmin.from('hotel_properties').select('*').eq('id', id).maybeSingle();
  if (!prop || (prop as { status: string }).status !== 'live') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const p = request.nextUrl.searchParams;
  const checkIn = p.get('checkIn') || '';
  const checkOut = p.get('checkOut') || '';
  const guests = Math.min(Math.max(Number(p.get('guests') ?? 1), 1), 16);

  const { data: rooms } = await supabaseAdmin.from('hotel_room_types').select('*').eq('property_id', id).eq('is_active', true);
  let priced: Array<Record<string, unknown>> = ((rooms ?? []) as Array<Record<string, unknown>>).map((r) => ({ ...r }));
  if (checkIn && checkOut) {
    try {
      const nights = nightsBetween(checkIn, checkOut);
      priced = [];
      for (const r of ((rooms ?? []) as Array<Record<string, unknown>>)) {
        if (Number(r.capacity ?? 1) < guests) continue;
        const pr = await priceRoom(r, nights);
        priced.push({ ...pr.room, nightly: pr.nightly, subtotalMinor: pr.subtotalMinor, available: pr.available, minStayOk: pr.minStayOk });
      }
    } catch {
      return NextResponse.json({ error: 'BAD_DATES' }, { status: 400 });
    }
  }
  const { data: reviews } = await supabaseAdmin.from('hotel_reviews').select('rating, title, body, reply, created_at').eq('property_id', id).eq('status', 'live').order('created_at', { ascending: false }).limit(20);
  const { data: policies } = await supabaseAdmin.from('hotel_cancellation_policies').select('hours_before, refund_pct').eq('property_id', id).order('hours_before', { ascending: false });

  return NextResponse.json({ property: prop, rooms: priced, reviews: reviews ?? [], cancellationPolicies: policies ?? [] });
}
