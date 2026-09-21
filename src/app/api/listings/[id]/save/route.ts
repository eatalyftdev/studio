/**
 * POST   /api/listings/[id]/save — follow a listing (price-drop + live pings).
 * DELETE /api/listings/[id]/save — unfollow.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/save', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  const { data: live } = await supabaseAdmin.from('listings').select('id, owner_uid').eq('id', id).eq('status', 'live').maybeSingle();
  const l = live as { owner_uid: string } | null;
  if (!live) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l?.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  const { error } = await supabaseAdmin.from('listing_saves').upsert({ user_uid: uid, listing_id: id }, { onConflict: 'user_uid,listing_id' });
  if (error) return NextResponse.json({ error: 'SAVE_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, saved: true });
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;
  await supabaseAdmin.from('listing_saves').delete().eq('user_uid', uid).eq('listing_id', id);
  return NextResponse.json({ success: true, saved: false });
}
