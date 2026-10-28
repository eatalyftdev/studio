import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const payoutId = searchParams.get('id');

    if (!userId) {
      return NextResponse.json({ error: 'userId required', status: 'missing_param' }, { status: 400 });
    }

    const db = getDb();

    if (payoutId) {
      // Single payout status check
      const payoutRef = db.collection('payouts').doc(payoutId);
      const payoutSnap = await payoutRef.get();

      if (!payoutSnap.exists) {
        return NextResponse.json({ error: 'Payout not found', status: 'not_found' }, { status: 404 });
      }

      const payout = payoutSnap.data()!;

      // Security: only return own payouts
      if (payout.user_id !== userId) {
        return NextResponse.json({ error: 'Access denied', status: 'forbidden' }, { status: 403 });
      }

      return NextResponse.json({ success: true, payout }, { status: 200 });
    } else {
      // List all payouts for user
      const payoutsRef = db.collection('payouts').where('user_id', '==', userId).orderBy('created_at', 'desc');
      const snapshot = await payoutsRef.get();
      const payouts = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));

      return NextResponse.json({ success: true, payouts }, { status: 200 });
    }
  } catch (error) {
    console.error('[Payments Withdrawal] GET error:', error);
    return NextResponse.json({ error: 'Internal error', status: 'failed' }, { status: 500 });
  }
}