/**
 * GET /api/hotels/trips — guest bookings split upcoming/past/cancelled.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/trips', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const { data, error } = await supabaseAdmin
    .from('hotel_bookings')
    .select('*, hotel_properties(name, city_name)')
    .eq('user_uid', tokenResult.decoded.uid)
    .order('check_in', { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: 'TRIPS_FAILED', message: error.message }, { status: 500 });
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const cancelled = rows.filter((b) => ['cancelled', 'refunded'].includes(b.status as string));
  const past = rows.filter((b) => !['cancelled', 'refunded'].includes(b.status as string) && String(b.check_out) < new Date().toISOString().slice(0, 10));
  const upcoming = rows.filter((b) => !['cancelled', 'refunded'].includes(b.status as string) && String(b.check_out) >= new Date().toISOString().slice(0, 10));
  return NextResponse.json({ upcoming, past, cancelled });
}
