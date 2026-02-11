import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Secure Payment Initiation Node.
 * Bypasses client rules to trigger MeSomb USSD push requests.
 * Standardized to Node.js runtime to ensure Admin SDK compliance.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { paymentRequestId, phoneNumber, service } = await request.json();

    if (!paymentRequestId || !phoneNumber || !service) {
      return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    }

    const db = getDb();
    if (!db) {
        throw new Error("Firestore Admin SDK failed to initialize.");
    }

    // 1. Sanitize Phone Format (Must be 9 digits: 6xxxxxxxx for MeSomb)
    const sanitizedPhone = phoneNumber.replace(/\D/g, '').slice(-9);
    
    console.log(`[Payment] Process ID: ${paymentRequestId} | Target: ${sanitizedPhone} | Via: ${service}`);

    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const snap = await paymentRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "Payment request node not found in cluster." }, { status: 404 });
    }

    const data = snap.data();
    if (data?.status !== "PENDING") {
      return NextResponse.json({ error: `Request already processed (Status: ${data?.status})` }, { status: 400 });
    }

    // 2. Fetch Gateway Credentials via Admin SDK (Bypassing Rules)
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!settingsSnap.exists || !config || !config.applicationKey || !config.accessKey) {
      console.error("[Payment] MeSomb Config missing at system/settings/payments/mesomb");
      return NextResponse.json({ error: "Gateway node offline. Configuration missing." }, { status: 503 });
    }

    // 3. Trigger MeSomb Collection Protocol
    const nonce = `EATA_${paymentRequestId}`;
    const baseUrl = config.mode === 'live' ? 'https://mesomb.com' : 'https://mesomb.com'; // Some versions use sandbox.mesomb.com
    const endpoint = `${baseUrl}/api/v1.1/payment/collect/`;

    console.log(`[Payment] Dialing Gateway Endpoint: ${endpoint} (Mode: ${config.mode || 'default'})`);

    const response = await fetch(endpoint, {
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
            reference: nonce
        })
    });

    const responseText = await response.text();
    console.log("[Payment] MeSomb Raw Response:", responseText);

    let result;
    try {
        result = JSON.parse(responseText);
    } catch (e) {
        console.error("[Payment] Gateway returned non-JSON response. Check logs above.");
        return NextResponse.json({ 
            error: "Gateway protocol mismatch", 
            detail: responseText.substring(0, 500) 
        }, { status: 502 });
    }

    if (response.status !== 200) {
        return NextResponse.json({ 
            error: result.detail || result.message || "Gateway rejected the handshake.",
            gatewayStatus: response.status 
        }, { status: response.status });
    }

    // 4. Transition Request to PROCESSING
    await paymentRef.update({
      status: "PROCESSING",
      gatewayRef: result.id || null,
      serviceProvider: service,
      payerNumber: sanitizedPhone,
      updatedAt: Timestamp.now()
    });

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("[Payment] Fatal Gateway Node Failure:", error.message);
    return NextResponse.json({ 
        error: "Internal Processing Failure", 
        detail: error.message
    }, { status: 500 });
  }
}
