import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const MESOMB_MICROSERVICE_URL = process.env.MESOMB_MICROSERVICE_URL || 'https://mesomb.eatalyft.cm';

export async function POST(request: NextRequest) {
  try {
    const { paymentRequestId, phoneNumber, service } = await request.json();

    if (!paymentRequestId || !phoneNumber || !service) {
      return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    }

    const db = getDb();

    // 1. Audit Request Manifest
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
      return NextResponse.json({ error: "Payment manifest not found." }, { status: 404 });
    }

    const paymentData = pSnap.data()!;

    // Idempotency guard
    if (paymentData.status === 'SUCCESS') {
      return NextResponse.json({ error: "Payment already settled.", status: "SUCCESS" }, { status: 409 });
    }

    // 2. Calculate 3% protocol fee
    const netAmount = Number(paymentData.amount || 0);
    const protocolFee = Math.ceil(netAmount * 0.03);
    const totalToCharge = netAmount + protocolFee;

    // 3. Initialize Ledger Entry before charging
    const transactionRef = db.collection('transactions').doc(paymentRequestId);
    await transactionRef.set({
      id: paymentRequestId,
      userId: paymentData.userId,
      amount: netAmount,
      fee: protocolFee,
      totalAmount: totalToCharge,
      type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
      status: 'pending',
      details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
      serviceType: paymentData.missionMetadata?.type || 'Top-Up',
      method: 'momo',
      reference: paymentRequestId,
      transactionDate: Timestamp.now(),
      updatedAt: Timestamp.now()
    }, { merge: true });

    await paymentRef.update({
      fee: protocolFee,
      totalToCharge: totalToCharge,
      reference: paymentRequestId,
      updatedAt: Timestamp.now()
    });

    // 4. Dispatch to MeSomb microservice
    console.log(`[EataPay] Forwarding to microservice: ${MESOMB_MICROSERVICE_URL}/api/payments/collect`);

    let msResponse: Response;
    try {
      msResponse = await fetch(`${MESOMB_MICROSERVICE_URL}/api/payments/collect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneNumber,
          amount: totalToCharge,
          userId: paymentData.userId,
          type: paymentData.missionMetadata?.type || 'Top-Up',
          transactionRef: paymentRequestId,
          service: service,
        }),
      });
    } catch (fetchErr: any) {
      console.error("[EataPay] Microservice unreachable:", fetchErr.message);
      const batch = db.batch();
      batch.update(paymentRef, { status: "FAILED", failureReason: "Microservice unreachable", updatedAt: Timestamp.now() });
      batch.update(transactionRef, { status: 'failed', error: fetchErr.message, updatedAt: Timestamp.now() });
      await batch.commit();
      return NextResponse.json({ error: "Payment microservice unreachable.", detail: fetchErr.message }, { status: 502 });
    }

    let msData: any;
    try {
      msData = await msResponse.json();
    } catch {
      msData = {};
    }

    if (!msResponse.ok || msData.success === false) {
      const errMsg = msData.error || `Microservice responded with HTTP ${msResponse.status}`;
      console.error("[EataPay] Microservice rejected:", errMsg);
      const batch = db.batch();
      batch.update(paymentRef, { status: "FAILED", failureReason: errMsg, updatedAt: Timestamp.now() });
      batch.update(transactionRef, { status: 'failed', error: errMsg, updatedAt: Timestamp.now() });
      await batch.commit();
      return NextResponse.json({ error: "Payment gateway rejected.", detail: errMsg }, { status: 502 });
    }

    // 5. Update ledger to processing state
    const returnedRef = msData.transactionRef || paymentRequestId;
    await paymentRef.update({
      status: 'PROCESSING',
      gatewayRef: returnedRef,
      updatedAt: Timestamp.now()
    });

    await transactionRef.update({
      status: 'processing',
      gatewayRef: returnedRef,
      updatedAt: Timestamp.now()
    });

    console.log(`[EataPay] Payment dispatched — ref: ${returnedRef}`);

    return NextResponse.json({
      success: true,
      transactionId: returnedRef,
      status: "PROMPTED"
    });

  } catch (error: any) {
    console.error("[Payment API] Fatal failure:", error.message);
    return NextResponse.json({ error: "Internal failure.", detail: error.message }, { status: 500 });
  }
}
