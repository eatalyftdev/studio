import { NextRequest, NextResponse } from 'next/server';
import { checkTransaction, getMicroserviceStatus } from '@/lib/mesomb-client';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Transaction Status Check
 * Queries the microservice for a transaction's current state and syncs to Firestore.
 * GET /api/payments/status                → microservice system status
 * GET /api/payments/status?ref=<reference> → specific transaction status
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get('ref');

  // System status ping
  if (!reference) {
    const status = await getMicroserviceStatus();
    return NextResponse.json(status);
  }

  // Transaction status check
  const result = await checkTransaction(reference);

  if (!result.success) {
    return NextResponse.json({ error: (result as { error?: string }).error || 'Transaction not found' }, { status: 404 });
  }

  // Optionally sync status back to Firestore
  try {
    const db = getDb();
    const statusRaw = (result.status || '').toUpperCase();
    const succeeded = ['SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'PAID'].includes(statusRaw);
    const failed    = ['FAILED', 'FAIL', 'ERROR', 'CANCELLED', 'EXPIRED'].includes(statusRaw);

    if (succeeded || failed) {
      const prRef = db.collection('payment_requests').doc(reference);
      const txRef = db.collection('transactions').doc(reference);

      const prSnap = await prRef.get();
      if (prSnap.exists && prSnap.data()?.status === 'PROCESSING') {
        const batch = db.batch();
        batch.update(prRef, {
          status: succeeded ? 'SUCCESS' : 'FAILED',
          updatedAt: Timestamp.now()
        });
        batch.update(txRef, {
          status: succeeded ? 'success' : 'failed',
          updatedAt: Timestamp.now()
        });
        await batch.commit();
      }
    }
  } catch {
    // Firestore sync is best-effort; don't fail the response
  }

  return NextResponse.json(result);
}
