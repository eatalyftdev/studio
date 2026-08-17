import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment, PaymentError } from '@/lib/payment';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { validateBody, z, AmountSchema, PhoneSchema } from '@/lib/validate';

/**
 * @fileOverview Universal Payment Processing Node.
 * Handles wallet top-ups and direct payment requests from wallet pages.
 * Delegates MeSomb collection to the EataLyft Payment Microservice.
 *
 * Security: Firebase token required. userId is taken from the verified token,
 * never from the request body, to prevent identity spoofing.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const PaymentSchema = z.object({
  payer:       PhoneSchema,
  amount:      AmountSchema,
  service:     z.enum(['MTN', 'ORANGE']),
  serviceType: z.string().max(100).optional(),
  details:     z.string().max(500).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/payments', 10, 60 * 60 * 1000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const userId = auth.decoded.uid;

  const validation = await validateBody(request, PaymentSchema);
  if (!validation.success) return validation.response;
  const { payer, amount, service, serviceType, details } = validation.data;

  try {
    const db = getDb();
    const prRef = db.collection('payment_requests').doc();
    const prId = prRef.id;

    await prRef.set({
      id: prId,
      userId,
      amount,
      type: serviceType ? 'SERVICE' : 'TOPUP',
      status: 'PENDING',
      details: details || `${serviceType || 'Wallet Top-Up'} via ${service}`,
      missionMetadata: serviceType && serviceType !== 'Wallet Top-Up'
        ? { type: serviceType, id: prId }
        : null,
      reference: prId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });

    const result = await initiateRailwayPayment({
      paymentRequestId: prId,
      userId,
      amount,
      phoneNumber: payer,
      service,
      serviceType: serviceType || 'Wallet',
      missionId: prId
    });

    return NextResponse.json({
      success: true,
      transactionId: prId,
      gatewayRef: result.data?.transactionId,
      status: result.data?.status
    });

  } catch (error) {
    if (error instanceof PaymentError) {
      const status = error.reason === 'DUPLICATE_PAYMENT' ? 409 :
        ['GATEWAY_BLOCKED', 'NETWORK_ERROR', 'TIMEOUT', 'MICROSERVICE_ERROR'].includes(error.reason) ? 503 : 400;
      return NextResponse.json(
        { success: false, error: error.reason, reason: error.reason, message: error.userMessage, retryable: status === 503 },
        { status }
      );
    }
    console.error('[Payments API] Unexpected payment failure:', error);
    return NextResponse.json(
      { success: false, error: 'PAYMENT_FAILED', message: 'Payment could not be processed. Please try again.' },
      { status: 500 }
    );
  }
}
