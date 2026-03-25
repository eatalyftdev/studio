import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Universal Payment Processing Node.
 * Handles wallet top-ups and direct payment requests from wallet pages.
 * Delegates MeSomb collection to the EataLyft Payment Microservice.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const { userId, payer, amount, service, serviceType, details } = payload;

    if (!userId || !payer || !amount || !service) {
      return NextResponse.json({ success: false, error: "Missing parameters." }, { status: 400 });
    }

    const db = getDb();
    const prRef = db.collection('payment_requests').doc();
    const prId = prRef.id;

    // 1. Create payment request manifest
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

    // 2. Delegate to initiation route (which calls the microservice)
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
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
