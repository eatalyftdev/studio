import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Serverless Initiation Node.
 * Bypasses client rules to trigger MeSomb USSD push.
 */
export async function POST(request: NextRequest) {
  try {
    const { paymentRequestId, phoneNumber, service } = await request.json();

    if (!paymentRequestId || !phoneNumber || !service) {
      return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    }

    const paymentRef = adminDb.collection('payment_requests').doc(paymentRequestId);
    const snap = await paymentRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "Payment request not found." }, { status: 404 });
    }

    const data = snap.data();
    if (data?.status !== "PENDING") {
      return NextResponse.json({ error: "Request already processed or invalid." }, { status: 400 });
    }

    // 1. Fetch Gateway Credentials via Admin SDK
    const settingsRef = adminDb.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      return NextResponse.json({ error: "Payment gateway not configured." }, { status: 500 });
    }

    // 2. Initiate MeSomb Collection
    // CRITICAL: We use the full paymentRequestId as the nonce for reliable webhook matching
    const nonce = `EATA_${paymentRequestId}`;
    
    const response = await fetch('https://mesomb.com/api/v1.1/payment/collect/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: data.amount,
            service: service,
            payer: phoneNumber,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: `EataPay_${paymentRequestId.substring(0, 5)}`
        })
    });

    const result = await response.json();

    if (response.status !== 200) {
        return NextResponse.json({ error: result.detail || "Gateway rejected the request." }, { status: response.status });
    }

    // 3. Transition Request to PROCESSING
    await paymentRef.update({
      status: "PROCESSING",
      gatewayRef: result.id || null,
      serviceProvider: service,
      payerNumber: phoneNumber,
      updatedAt: Timestamp.now()
    });

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("Vercel: Payment Initiation Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}