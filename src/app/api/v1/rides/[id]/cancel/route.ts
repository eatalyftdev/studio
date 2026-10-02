/**
 * POST /api/v1/rides/{id}/cancel  —  Jarvis intent: RIDE_CANCEL
 *
 * Real implementation: rider (or dispatch/admin) cancels before pickup
 * (searching/matched). In-progress rides need support.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CANCELLABLE = new Set(['searching', 'matched', 'pending']);
const PRIVILEGED = new Set(['admin', 'dispatch', 'dispatcher']);

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  let body: unknown = {};
  try { body = await req.json(); } catch { body = {}; }
  const userId = (body as { user_id?: string })?.user_id || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  const q = await consumeJarvisQuota(userId);
  if (!q.success) return jarvisBadRequest(`Rate limit exceeded; retry in ${q.retryAfter}s`);
  const { id } = await ctx.params;

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const ref = db.collection('rides').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    const r = snap.data() as Record<string, unknown>;
    const owner = String(r.userId || '') === userId;
    const privileged = PRIVILEGED.has(a.role || '');
    if (!owner && !privileged) {
      return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    }
    const status = String(r.status || 'searching');
    if (!CANCELLABLE.has(status)) {
      return NextResponse.json(
        { success: false, error: 'TOO_LATE', message: `Ride is already ${status}; contact support to cancel.` },
        { status: 422 }
      );
    }
    await db.runTransaction(async (tx) => {
      tx.update(ref, { status: 'cancelled', cancelledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      const driverId = String(r.driverId || '');
      if (driverId) {
        tx.update(db.collection('drivers').doc(driverId), {
          availability: 'available', currentJobId: null, updatedAt: FieldValue.serverTimestamp(),
        });
      }
    });
    await db.collection('audits').add({
      action: 'ride_cancelled', rideId: id, userId, via: 'jarvis',
      timestamp: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ success: true, intent: 'RIDE_CANCEL', ride_id: id, status: 'cancelled' });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'CANCEL_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
