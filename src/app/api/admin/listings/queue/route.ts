/**
 * Admin listings moderation (Phase 4).
 *   GET  /api/admin/listings/queue?status=pending_review|flagged&limit
 *   POST /api/admin/listings/review { id, decision: approve|reject|flag, reason? }
 * Approve → live; reject → rejected + reason (required); flag → flagged.
 * All decisions audit-logged. Permissions: content (queue), content (review).
 * Realtor is notified best-effort via FCM hook shape (no-op without wiring).
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, id: string, details: unknown) {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: `listings:${action}`,
      targetType: 'listing',
      targetId: id,
      details: (details ?? {}) as Record<string, unknown>,
    });
  } catch {
    // best-effort
  }
}

const GET_QUEUE = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const status = p.get('status') || 'pending_review';
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100), 1), 300);
  if (!['pending_review', 'flagged', 'rejected', 'live'].includes(status)) {
    return NextResponse.json({ error: 'INVALID_STATUS' }, { status: 400 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });
  const snap = await db.collection('listings')
    .where('status', '==', status)
    .orderBy('created_at', 'asc')
    .limit(limit)
    .get();
  const items = snap.docs.map((d) => {
    const r = d.data() as Record<string, unknown>;
    const { geog: _g, ...rest } = r;
    void _g;
    return { id: d.id, ...rest };
  });
  await audit(auth.uid, 'queue:view', status, { count: items.length });
  return NextResponse.json({ items });
}, 'content');

export { GET_QUEUE as GET };

const ReviewSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(['approve', 'reject', 'flag']),
  reason: z.string().max(500).optional(),
});

const REVIEW = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = ReviewSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { id, decision, reason } = parsed.data;
  if (decision === 'reject' && !reason?.trim()) {
    return NextResponse.json({ error: 'REASON_REQUIRED', message: 'Rejecting requires a reason.' }, { status: 400 });
  }
  const status = decision === 'approve' ? 'live' : decision === 'reject' ? 'rejected' : 'flagged';
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  if (decision === 'approve') {
    // KYC required before publishing: re-check at approval time.
    const listingDoc = await db.collection('listings').doc(id).get();
    if (!listingDoc.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const ownerUid = (listingDoc.data() as Record<string, unknown>).owner_uid as string | undefined;
    if (!ownerUid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { kycTierOf } = await import('@/lib/listings');
    const { status: kyc } = await kycTierOf(ownerUid);
    if (kyc !== 'VERIFIED') {
      await audit(auth.uid, 'review:approve-blocked-kyc', id, { ownerUid, kyc });
      return NextResponse.json(
        { error: 'KYC_REQUIRED', message: 'Owner identity verification (VERIFIED) is required to publish.' },
        { status: 422 }
      );
    }
  }

  await db.collection('listings').doc(id).update({
    status,
    rejection_reason: decision === 'approve' ? null : (reason?.trim() || 'flagged by moderation'),
    updated_at: new Date().toISOString(),
  });
  await audit(auth.uid, `review:${decision}`, id, { reason: reason ?? null });
  // Unified notify (Phase 4): realtor gets approve/reject (+reason); a newly
  // live listing pings savers + matching saved searches. Fire-and-forget.
  runInBackground(async () => {
    try {
      const m = await import('@/lib/notify/listing-workflow');
      if (decision === 'approve') {
        await m.emitListingEvent({ listingId: id, event: 'listing.approved' });
        const l = await m.loadListing(id);
        if (l) {
          const [savers, searchers] = await Promise.all([m.listingSavers(id, l.owner_uid), m.savedSearchAudience(l)]);
          const seen = new Set<string>();
          const audience = [...savers, ...searchers].filter((t) => {
            if (seen.has(t.userId)) return false;
            seen.add(t.userId);
            return true;
          });
          if (audience.length > 0) {
            const { notifyEvent } = await import('@/lib/notify/service');
            await notifyEvent({ event: 'listing.live', entityId: id, targets: audience, params: { title: l.title, city: l.city_name, price: `${l.price_minor} ${l.currency}` } });
          }
        }
      } else if (decision === 'reject') {
        await m.emitListingEvent({ listingId: id, event: 'listing.rejected', params: { reason: reason?.trim() ?? '' } });
      }
    } catch { /* moderation must never break on notify */ }
  }, 'admin/listings/queue:notify');
  return NextResponse.json({ success: true, status });
}, 'content');

export { REVIEW as POST };
