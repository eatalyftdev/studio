import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { retrievePayment, isNotchConfigured } from '@/lib/notchpay-service';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Transaction Status Check (Notch Pay)
 * GET /api/payments/status                → gateway config status
 * GET /api/payments/status?ref=<reference> → transaction status (re-verified via Notch API)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get('ref');

  // System status ping
  if (!reference) {
    return NextResponse.json({
      success: true,
      status: isNotchConfigured() ? 'configured' : 'unconfigured',
      mode: 'notchpay',
      configured: isNotchConfigured(),
      message: isNotchConfigured()
        ? 'Notch Pay ready (in-system REST).'
        : 'Notch Pay keys missing — set NOTCHPAY_PUBLIC_KEY, NOTCHPAY_WEBHOOK_HASH.',
    });
  }

  // Transaction status check (re-verified against Notch API — never trusts cache).
  // MeSomb-fallback charges cannot be resolved by the Notch API, so we resolve
  // the stored gateway/reference first and fall back to the Firestore status.
  let verifyRef = reference;
  let gatewayName = 'notchpay';
  let firestoreStatus: string | null = null;
  try {
    const db = getDb();
    const txSnap = await db.collection('transactions').doc(reference).get();
    if (txSnap.exists) {
      const t = txSnap.data()!;
      gatewayName = String(t.gateway || t.provider || 'notchpay').toLowerCase();
      verifyRef = (t.notchReference as string) || reference;
      firestoreStatus = String(t.status ?? '') || null;
    }
  } catch {
    // best-effort — continue with the Notch API path
  }

  let result: { success: boolean; status?: string; transactionId?: string | null; reference?: string; gateway?: string; [k: string]: any };
  try {
    const r = await retrievePayment(verifyRef);
    if (!r.ok) throw new Error('CHECK_FAILED');
    result = {
      success: true,
      status: r.status === 'success' ? 'SUCCESS' : r.status === 'failed' ? 'FAILED' : 'PENDING',
      transactionId: ((r.transaction as any)?.reference as string) || reference,
      reference,
      gateway: gatewayName,
      raw: r.raw,
    };
  } catch {
    if (firestoreStatus) {
      // Firestore remains authoritative for non-Notch (MeSomb drain) rows.
      return NextResponse.json({
        success: true,
        status: firestoreStatus.toUpperCase(),
        reference,
        gateway: gatewayName,
        source: 'firestore',
      });
    }
    return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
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
