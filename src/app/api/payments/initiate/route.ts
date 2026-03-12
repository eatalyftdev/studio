import { NextRequest, NextResponse } from 'next/server';
import { PaymentOperation, RandomGenerator } from '@hachther/mesomb';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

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

    // 2. Calculate 2% fee
    const netAmount = Number(paymentData.amount || 0);
    const protocolFee = Math.ceil(netAmount * 0.03);
    const totalToCharge = netAmount + protocolFee;

    // 3. Resolve credentials: env vars first, Firestore config as fallback
    let applicationKey = process.env.MESOMB_APPLICATION_KEY;
    let accessKey = process.env.MESOMB_ACCESS_KEY;
    let secretKey = process.env.MESOMB_SECRET_KEY;

    if (!applicationKey || !accessKey || !secretKey) {
      const configSnap = await db.doc('system/settings/payments/mesomb').get();
      const config = configSnap.data();
      applicationKey = applicationKey || config?.applicationKey;
      accessKey = accessKey || config?.accessKey;
      secretKey = secretKey || config?.secretKey;
    }

    if (!applicationKey || !accessKey || !secretKey) {
      return NextResponse.json({ error: "MeSomb credentials not configured." }, { status: 500 });
    }

    // 4. Initialize Ledger Entry before charging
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
      updatedAt: Timestamp.now()
    });

    // 5. Call MeSomb SDK directly
    try {
      const payment = new PaymentOperation({ applicationKey, accessKey, secretKey });

      const response = await payment.makeCollect({
        amount: totalToCharge,
        service: service as 'MTN' | 'ORANGE',
        payer: phoneNumber,
        nonce: RandomGenerator.nonce(),
        trxID: paymentRequestId,
      });

      if (!response || !response.isOperationSuccess || !response.isOperationSuccess()) {
        throw new Error(`MeSomb operation failed: ${JSON.stringify(response)}`);
      }

      let gatewayTrxId = null;

if (response && response.transactions && response.transactions.length > 0) {
  gatewayTrxId = response.transactions[0].pk;
}

      await paymentRef.update({
        status: response.isTransactionSuccess() ? 'PROCESSING' : 'FAILED',
        gatewayRef: gatewayTrxId,
        updatedAt: Timestamp.now()
      });

      if (!response.isTransactionSuccess()) {
        await transactionRef.update({ status: 'failed', updatedAt: Timestamp.now() });
        throw new Error('MeSomb transaction was not accepted by the gateway.');
      }

      await transactionRef.update({ status: 'processing', gatewayTrxId, updatedAt: Timestamp.now() });

      return NextResponse.json({
        success: true,
        transactionId: gatewayTrxId,
        status: "PROMPTED"
      });

    } catch (gatewayError: any) {
      console.error("[MeSomb] Collect failed:", gatewayError.message);

      const batch = db.batch();
      batch.update(paymentRef, { status: "FAILED", failureReason: gatewayError.message, updatedAt: Timestamp.now() });
      batch.update(transactionRef, { status: 'failed', error: gatewayError.message, updatedAt: Timestamp.now() });
      await batch.commit();

      return NextResponse.json({ error: "Payment gateway rejected.", detail: gatewayError.message }, { status: 502 });
    }

  } catch (error: any) {
    console.error("[Payment API] Fatal failure:", error.message);
    return NextResponse.json({ error: "Internal failure.", detail: error.message }, { status: 500 });
  }
}
