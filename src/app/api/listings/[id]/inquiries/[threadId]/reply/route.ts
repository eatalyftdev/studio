/**
 * POST /api/listings/[id]/inquiries/[threadId]/reply — realtor ↔ inquirer reply (Phase 4).
 * Participants only (thread inquirer or listing owner). Marks the thread
 * answered and notifies the other side in realtime.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({ message: z.string().trim().min(1).max(2000) });

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; threadId: string }> },
): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/inquiries/reply', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id, threadId } = await ctx.params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: thread } = await supabaseAdmin.from('listing_inquiries').select('id, listing_id, user_uid').eq('id', threadId).eq('listing_id', id).maybeSingle();
  const t = thread as { id: string; listing_id: string; user_uid: string } | null;
  if (!t) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const { data: listing } = await supabaseAdmin.from('listings').select('owner_uid, title').eq('id', id).maybeSingle();
  const owner = (listing as { owner_uid: string; title: string } | null)?.owner_uid;
  if (!owner) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (uid !== t.user_uid && uid !== owner) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const { data: reply, error } = await supabaseAdmin.from('listing_inquiry_replies').insert({
    listing_id: id,
    inquiry_id: threadId,
    author_uid: uid,
    message: parsed.data.message,
  }).select('id').maybeSingle();
  if (error || !reply) return NextResponse.json({ error: 'REPLY_FAILED', message: error?.message }, { status: 500 });
  await supabaseAdmin.from('listing_inquiries').update({ status: 'answered' }).eq('id', threadId);

  // Notify the other side (inapp + push per matrix).
  const otherSide = uid === owner ? t.user_uid : owner;
  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({
      listingId: id,
      event: 'inquiry.replied',
      extraTargets: [{ userId: otherSide }],
      params: { preview: parsed.data.message.slice(0, 120) },
    });
  }, 'listings/inquiries/reply:notify');
  return NextResponse.json({ success: true, id: (reply as { id: string }).id });
}
