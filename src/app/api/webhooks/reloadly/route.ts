import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { verifyReloadlyWebhookSignature } from '@/lib/giftcards/reloadly';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/webhooks/reloadly — Reloadly gift-card event intake.
 *
 * Acknowledges within milliseconds (no downstream provider calls on the
 * request path): the payload is signature-verified when
 * `RELOADLY_WEBHOOK_SECRET` is configured, archived best-effort to Firestore
 * `reloadly_events/{id}`, and HTTP 200 is returned immediately so Reloadly
 * does not retry-storm. Wallet credit never happens here — redemptions are
 * settled only via the operator approval flow (`gc_payout_{id}` guard).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text().catch(() => '');

  const configured = Boolean(process.env.RELOADLY_WEBHOOK_SECRET);
  if (configured) {
    const signature =
      request.headers.get('x-reloadly-signature') ||
      request.headers.get('reloadly-signature') ||
      request.headers.get('x-signature');
    if (!verifyReloadlyWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ received: false, error: 'INVALID_SIGNATURE' }, { status: 401 });
    }
  }

  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    if (parsed && typeof parsed === 'object') payload = parsed as Record<string, unknown>;
  } catch {
    // Unparseable body: ack so the sender does not retry-storm.
    return NextResponse.json({ received: true, ignored: true });
  }

  const eventIdRaw =
    (typeof payload.transactionId === 'string' && payload.transactionId) ||
    (typeof payload.orderId === 'string' && payload.orderId) ||
    (typeof payload.id === 'string' && payload.id) ||
    (typeof payload.eventId === 'string' && payload.eventId) ||
    createHash('sha256').update(rawBody).digest('hex').slice(0, 32);

  try {
    const db = getAdminFirestore();
    if (db) {
      await db
        .collection('reloadly_events')
        .doc(eventIdRaw)
        .set(
          {
            eventType: typeof payload.eventType === 'string' ? payload.eventType : null,
            transactionId: typeof payload.transactionId === 'string' ? payload.transactionId : null,
            orderId: typeof payload.orderId === 'string' ? payload.orderId : null,
            status: typeof payload.status === 'string' ? payload.status : null,
            payload,
            receivedAt: new Date().toISOString(),
          },
          { merge: true },
        );
    }
  } catch (err) {
    console.warn('[webhooks/reloadly] archive skipped:', err instanceof Error ? err.message : err);
  }

  return NextResponse.json({ received: true });
}
