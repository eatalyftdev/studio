import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface RedemptionDoc {
  id: string;
  userId: string;
  userEmail: string;
  userPhone: string;
  giftCardId: string;
  giftCardBrand: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'already_used' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
  payoutId?: string;
}

const VALID_STATUSES = ['pending', 'approved', 'already_used', 'declined'] as const;

/**
 * GET /api/admin/giftcard-redemptions
 * List all redemptions (admin view).
 */
export const GET = withAuth(async () => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const snap = await db.collection('giftcard_redemptions').orderBy('createdAt', 'desc').get();
  const redemptions = snap.docs
    .filter((d) => d.id !== '_init')
    .map((d) => ({ id: d.id, ...d.data() } as RedemptionDoc));

  return NextResponse.json({ redemptions });
}, { requireRole: 'admin' });

/**
 * PATCH /api/admin/giftcard-redemptions
 * Approve or mark a redemption as already used.
 * Body: { id, status: 'approved' | 'already_used' | 'declined' }
 */
export const PATCH = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let body: any = {};
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const { id, status } = body;
  if (!id || typeof id !== 'string') return NextResponse.json({ error: 'id (string) required' }, { status: 400 });
  if (!status || !VALID_STATUSES.includes(status)) return NextResponse.json({ error: `status must be one of ${VALID_STATUSES.join(', ')}` }, { status: 400 });

  const update: Record<string, any> = {
    status,
    updatedBy: decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (status === 'approved') {
    update.payoutId = `gc_payout_${id}`;
  }

  await db.collection('giftcard_redemptions').doc(id).set(update, { merge: true });

  return NextResponse.json({ success: true, id, status, payoutId: update.payoutId });
}, { requireRole: 'admin' });
