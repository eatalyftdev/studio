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

    // SANITIZE: Cameroon numbers must be 9 digits (e.g. 677123456)
    const sanitizedPhone = phoneNumber.replace(/\D/g, '').slice(-9);
    
    console.log(`[Payment] Initiating request: ${paymentRequestId} for ${sanitizedPhone} via ${service}`);

    const paymentRef = adminDb.collection('payment_requests').doc(paymentRequestId);
    const snap = await paymentRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "Payment request not found in cluster." }, { status: 404 });
    }

    const data = snap.data();
    if (data?.status !== "PENDING") {
      return NextResponse.json({ error: "Request already processed." }, { status: 400 });
    }

    // 1. Fetch Gateway Credentials via Admin SDK (Bypass rules)
    const settingsRef = adminDb.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    
    if (!settingsSnap.exists) {
        console.error("[Payment] Critical Error: MeSomb configuration document missing at system/settings/payments/mesomb");
        return NextResponse.json({ error: "Gateway node uninitialized. Contact support." }, { status: 500 });
    }

    const config = settingsSnap.data();
    if (!config || !config.applicationKey || !config.accessKey) {
      return NextResponse.json({ error: "Payment gateway keys missing." }, { status: 500 });
    }

    // 2. Initiate MeSomb Collection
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
            payer: sanitizedPhone,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: `EataPay_${paymentRequestId.substring(0, 5)}`
        })
    });

    const result = await response.json();
    console.log("[Payment] MeSomb Response:", result);

    if (response.status !== 200) {
        return NextResponse.json({ error: result.detail || result.message || "Gateway rejected the request." }, { status: response.status });
    }

    // 3. Transition Request to PROCESSING
    await paymentRef.update({
      status: "PROCESSING",
      gatewayRef: result.id || null,
      serviceProvider: service,
      payerNumber: sanitizedPhone,
      updatedAt: Timestamp.now()
    });

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("[Payment] Vercel Initiation Node Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
