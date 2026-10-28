/**
 * POST /api/user/services/{slug}/pay
 *
 * Customer kicks off a service order payment: handyman or nanny. The route
 * creates the payment manifest (`payment_requests/{orderId}`) from the
 * trusted SERVICES pricing (never the client's amount), then dispatches
 * through the same initiation node as every other charge
 * (`POST /api/payments/initiate`). The webhook remains the only place that
 * finalizes status and credits wallets.
 *
 * Authenticated as the EataLyft customer (session cookie). Boxo is not
 * involved here — this is Eatalyft's own payment system, per Part D.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { getServiceBySlug } from '@/lib/services-config';
import { logger } from '@/lib/server-logger';
import { POST as initiatePayment } from '@/app/api/payments/initiate/route';

const BodySchema = z.object({
  serviceType: z.enum(['handyman', 'nanny']),
  address: z.string().trim().min(3).max(500),
  locationDetails: z.string().trim().max(500).optional(),
  scheduledAt: z.string().datetime().optional(),
  description: z.string().trim().max(2000).optional(),
  method: z.enum(['wallet', 'mtn', 'orange', 'card']),
  phone: z.string().trim().min(1).max(50).optional(),
});

const SERVICE_TITLE: Record<'handyman' | 'nanny', string> = {
  handyman: 'Handyman',
  nanny: 'Nanny',
};

const POST_HANDLER = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const uid = decoded.uid;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;

  const svc = getServiceBySlug(b.serviceType);
  if (!svc || !svc.pricing) {
    return NextResponse.json({ error: 'SERVICE_UNAVAILABLE' }, { status: 400 });
  }

  if ((b.method === 'mtn' || b.method === 'orange') && !b.phone) {
    return NextResponse.json({ error: 'PHONE_REQUIRED' }, { status: 400 });
  }

  const netAmount = Math.max(0, Math.floor(Number(svc.pricing.startingFrom || 0)));
  // The initiate node adds the 2% platform fee server-side; we only store the
  // customer-facing net amount in the manifest. Server recomputes — client
  // totals are display-only.
  if (netAmount <= 0) {
    return NextResponse.json({ error: 'INVALID_AMOUNT' }, { status: 400 });
  }

  const orderId = `svc_${uid}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const manifest = {
    userId: uid,
    amount: netAmount,
    currency: 'XAF',
    status: 'pending',
    missionMetadata: { type: SERVICE_TITLE[b.serviceType], id: orderId },
    type: SERVICE_TITLE[b.serviceType],
    serviceType: SERVICE_TITLE[b.serviceType],
    address: b.address,
    locationDetails: b.locationDetails ?? null,
    scheduledAt: b.scheduledAt ?? null,
    description: b.description ?? null,
    paymentMethod: b.method,
    phone: b.phone ?? null,
    createdAt: new Date().toISOString(),
  };
  try {
    await getDb().collection('payment_requests').doc(orderId).set(manifest);
  } catch (err) {
    logger.error('[services/pay] manifest write failed', {
      extra: { uid, orderId, error: err instanceof Error ? err.message : String(err) },
    });
    return NextResponse.json({ error: 'STORE_ERROR' }, { status: 500 });
  }

  // Re-use the canonical initiation node, forwarding the session cookie so
  // its own `withAuth` gate and rate limit apply. Rate limit keyed by IP +
  // route inside `withAuth`; this path is `/api/user/services/*/pay`.
  const initReq = new Request('http://localhost/api/payments/initiate', {
    method: 'POST',
    headers: {
      cookie: request.headers.get('cookie') ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      paymentRequestId: orderId,
      service: b.method.toUpperCase(),
      ...(b.phone ? { phoneNumber: b.phone } : {}),
    }),
  });

  let res: NextResponse;
  try {
    res = await initiatePayment(initReq as unknown as NextRequest, { params: {} });
  } catch (err) {
    logger.error('[services/pay] initiate threw', {
      extra: { uid, orderId, error: err instanceof Error ? err.message : String(err) },
    });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }

  const json = await res.json();
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: json.error ?? 'PAYMENT_FAILED', message: json.message },
      { status: res.status },
    );
  }

  return NextResponse.json({
    ok: true,
    reference: json.reference,
    trxID: json.trxID,
    status: json.status,
    amount: json.amount,
    total: json.total,
    currency: json.currency,
    gateway: json.gateway,
    authorizationUrl: json.authorizationUrl ?? null,
    message: json.message,
  });
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = POST_HANDLER;
