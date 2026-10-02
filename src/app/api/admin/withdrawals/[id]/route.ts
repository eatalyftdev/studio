export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { initiateProviderTransfer, reverseToWallet } from '@/lib/withdrawals/service';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const BodySchema = z.object({
  action: z.enum(['approve', 'reject', 'retry']),
  note: z.string().max(500).optional(),
});

/**
 * POST /api/admin/withdrawals/[id] — {approve|reject|retry}.
 * approve: pending_approval → processing (provider transfer starts).
 * reject: pending_approval → cancelled + hold returns to wallet.
 * retry: failed → processing (new provider attempt, same internal ref).
 * Auth: `payouts` permission. Every move is audited + mirrored.
 */
export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext, ctx: Ctx) => {
  const { id } = await ctx.params;
  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const docRef = db.collection('withdrawals').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const w = snap.data() as Record<string, unknown>;
  const status = String(w.status);

  try {
    if (parsed.data.action === 'approve') {
      if (status !== 'pending_approval') {
        return NextResponse.json({ error: `Cannot approve from ${status}.` }, { status: 422 });
      }
      const out = await initiateProviderTransfer(id, auth.uid);
      await db.collection('audits').add({
        action: 'withdrawal_approved', withdrawalRef: id, adminUid: auth.uid,
        note: parsed.data.note ?? null, timestamp: FieldValue.serverTimestamp(),
      });
      return NextResponse.json(out);
    }
    if (parsed.data.action === 'reject') {
      if (status !== 'pending_approval') {
        return NextResponse.json({ error: `Cannot reject from ${status}.` }, { status: 422 });
      }
      const amount = Number(w.amount || 0);
      await db.runTransaction(async (tx) => {
        tx.set(db.collection('wallets').doc(String(w.userId)), { balance: FieldValue.increment(amount), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.update(docRef, { status: 'cancelled', cancelReason: parsed.data.note || 'admin-rejected', updatedAt: FieldValue.serverTimestamp() });
      });
      await db.collection('audits').add({
        action: 'withdrawal_rejected', withdrawalRef: id, adminUid: auth.uid,
        note: parsed.data.note ?? null, timestamp: FieldValue.serverTimestamp(),
      });
      logger.info('withdrawal rejected', { userId: auth.uid, extra: { id } });
      return NextResponse.json({ success: true, reference: id, status: 'cancelled' });
    }
    // retry
    if (status !== 'failed') {
      return NextResponse.json({ error: `Cannot retry from ${status}.` }, { status: 422 });
    }
    const out = await initiateProviderTransfer(id, auth.uid);
    await db.collection('audits').add({
      action: 'withdrawal_retried', withdrawalRef: id, adminUid: auth.uid,
      note: parsed.data.note ?? null, timestamp: FieldValue.serverTimestamp(),
    });
    return NextResponse.json(out);
  } catch (err) {
    const st = (err as { status?: number }).status ?? 500;
    const message = err instanceof Error ? err.message : 'Action failed.';
    logger.error('admin withdrawal action failed', { userId: auth.uid, extra: { id, err: message } });
    return NextResponse.json({ error: st === 500 ? 'INTERNAL_ERROR' : message, message }, { status: st });
  }
}, 'payouts');
