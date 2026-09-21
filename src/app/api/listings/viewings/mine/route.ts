/**
 * GET /api/listings/viewings/mine — upcoming viewings on the caller's
 * listings (owner). Powers realtor calendars + reminder counts.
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
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/viewings/mine', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  const { data: mine } = await supabaseAdmin.from('listings').select('id').eq('owner_uid', uid).limit(200);
  const ids = ((mine ?? []) as Array<{ id: string }>).map((l) => l.id);
  if (ids.length === 0) return NextResponse.json({ items: [] });
  const { data, error } = await supabaseAdmin
    .from('listing_viewings')
    .select('id, listing_id, user_uid, scheduled_at, status, reminder_sent')
    .in('listing_id', ids)
    .gte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(100);
  if (error) return NextResponse.json({ error: 'VIEWINGS_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}
