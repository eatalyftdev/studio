/**
 * GET    /api/saved-searches/mine — own saved searches (see ./mine/route.ts pattern below).
 * POST   /api/saved-searches { countryCode, cityName?, kind?, maxPriceMinor? } — create.
 * DELETE /api/saved-searches?id= — remove own.
 * Matching searches get listing.live pings when a listing is approved.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CreateSchema = z.object({
  countryCode: z.string().length(2),
  cityName: z.string().min(1).max(80).optional(),
  kind: z.enum(['rent', 'sale', 'wanted', 'hotel', 'other', '']).optional(),
  maxPriceMinor: z.number().int().min(0).optional(),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { data, error } = await supabaseAdmin.from('saved_searches').select('*').eq('user_uid', uid).order('created_at', { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: 'SEARCH_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/saved-searches', 20, 60_000);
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

  const { count } = await supabaseAdmin.from('saved_searches').select('id', { count: 'exact', head: true }).eq('user_uid', uid);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: 'SEARCH_CAP', message: 'Max 20 saved searches.' }, { status: 422 });

  const { data, error } = await supabaseAdmin.from('saved_searches').insert({
    user_uid: uid,
    country_code: b.countryCode.toUpperCase(),
    city_name: b.cityName ?? '',
    kind: b.kind ?? '',
    max_price_minor: b.maxPriceMinor ?? null,
  }).select('id').maybeSingle();
  if (error || !data) return NextResponse.json({ error: 'SEARCH_FAILED', message: error?.message }, { status: 500 });
  return NextResponse.json({ success: true, id: (data as { id: string }).id });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  await supabaseAdmin.from('saved_searches').delete().eq('id', id).eq('user_uid', uid);
  return NextResponse.json({ success: true });
}
