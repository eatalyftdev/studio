/**
 * PATCH /api/listings/viewings/[id] — manage a viewing (Phase 4).
 *   { action: accept|decline|reschedule|cancel|complete, scheduled_at? }
 * Owner (realtor) may accept/decline/reschedule/complete; the requester may
 * cancel/reschedule. Both sides notified in realtime.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  action: z.enum(['accept', 'decline', 'reschedule', 'cancel', 'complete']),
  scheduled_at: z.string().datetime().optional(),
});

const TO_STATUS: Record<string, string> = {
  accept: 'scheduled',
  reschedule: 'scheduled',
  decline: 'cancelled',
  cancel: 'cancelled',
  complete: 'done',
};

const TO_EVENT: Record<string, 'viewing.accepted' | 'viewing.declined' | 'viewing.rescheduled'> = {
  accept: 'viewing.accepted',
  reschedule: 'viewing.rescheduled',
  decline: 'viewing.declined',
  cancel: 'viewing.declined',
};

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/viewings/manage', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { action, scheduled_at } = parsed.data;
  if (action === 'reschedule' && !scheduled_at) {
    return NextResponse.json({ error: 'SCHEDULED_AT_REQUIRED' }, { status: 400 });
  }
  if (scheduled_at && new Date(scheduled_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: 'PAST_DATE' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const viewingSnap = await db.collection('listing_viewings').doc(id).get();
  if (!viewingSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const v = viewingSnap.data() as { id: string; listing_id: string; user_uid: string; status: string; scheduled_at: string };
  if (v.status !== 'scheduled') return NextResponse.json({ error: 'TERMINAL_STATE' }, { status: 409 });

  const listingSnap = await db.collection('listings').doc(v.listing_id).get();
  if (!listingSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const owner = (listingSnap.data() as { owner_uid: string })?.owner_uid;
  if (!owner) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const isOwner = owner === uid;
  const isRequester = v.user_uid === uid;
  const ownerActions = ['accept', 'decline', 'reschedule', 'complete'];
  const requesterActions = ['cancel', 'reschedule'];
  if (isOwner && !ownerActions.includes(action)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  if (!isOwner && !(isRequester && requesterActions.includes(action))) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }

  const patch: Record<string, unknown> = { status: TO_STATUS[action] };
  if (scheduled_at) patch.scheduled_at = scheduled_at;
  await db.collection('listing_viewings').doc(id).update(patch);

  if (action !== 'complete') {
    const otherSide = isOwner ? v.user_uid : owner;
    const slot = String(scheduled_at ?? v.scheduled_at);
    runInBackground(async () => {
      const m = await import('@/lib/notify/listing-workflow');
      await m.emitListingEvent({
        listingId: v.listing_id,
        event: TO_EVENT[action],
        extraTargets: [{ userId: otherSide }],
        params: { slot },
      });
    }, 'listings/viewings/update:notify');
  }
  return NextResponse.json({ success: true, status: TO_STATUS[action] });
}
