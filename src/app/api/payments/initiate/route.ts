import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Hardened Payment Initiation Node.
 * Enforces Node.js runtime and strictly standardizes the MeSomb handshake.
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
    
    // 1. Diagnostic Privilege Ping
    try {
        await db.collection("admin_test").doc("ping").set({
            lastPing: Timestamp.now(),
            status: "SUCCESS",
            node: "initiation_node"
        });
        console.log("[Admin SDK] Diagnostic: SUCCESS. SDK is operating with privileged authority.");
    } catch (e: any) {
        console.error("[Admin SDK] Diagnostic: FAILED.", e.message);
    }

    // 2. Fetch Gateway Credentials
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!settingsSnap.exists || !config || !config.applicationKey || !config.accessKey || !config.secretKey) {
      console.error("[Payment] MeSomb Credentials missing or incomplete in Firestore.");
      return NextResponse.json({ error: "Gateway node offline. Configuration missing." }, { status: 503 });
    }

    // 3. Sanitize Phone Format (Local 9-digit format: 6xxxxxxxx)
    const sanitizedPhone = phoneNumber.replace(/\D/g, '').slice(-9);
    const nonce = `EATA_${paymentRequestId}`;
    
    // CRITICAL: MeSomb API is on the 'api' subdomain. Main domain returns HTML 404s.
    const mode = config.mode || 'live';
    const endpoint = "https://api.mesomb.com/api/v1.1/payment/collect/";
    
    console.log(`[Payment] Dialing Gateway Endpoint: ${endpoint} (Mode: ${mode})`);
    console.log(`[Payment] Process ID: ${paymentRequestId} | Target: ${sanitizedPhone} | Via: ${service}`);

    // 4. Execute Handshake
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json', // Force JSON response
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: 100, // Minimal amount for initiation testing
            service: service,
            payer: sanitizedPhone,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: nonce
        })
    });

    console.log("[Payment] Gateway HTTP Status:", response.status);
    const responseText = await response.text();
    
    let result;
    try {
        result = JSON.parse(responseText);
        console.log("[Payment] Gateway JSON Response:", JSON.stringify(result, null, 2));
    } catch (e) {
        console.error("[Payment] Gateway returned non-JSON response. Check logs above.");
        console.log("[Payment] MeSomb Raw Response:", responseText.substring(0, 1000));
        return NextResponse.json({ 
            error: "Gateway protocol mismatch", 
            status: response.status,
            detail: responseText.substring(0, 200) 
        }, { status: 502 });
    }

    if (!response.ok) {
        return NextResponse.json({ 
            error: result.detail || result.message || "Gateway handshake rejected.",
            code: result.code || "UNKNOWN_GATEWAY_ERROR",
            status: response.status
        }, { status: response.status });
    }

    // 5. Update Request State
    await db.collection('payment_requests').doc(paymentRequestId).update({
      status: "PROCESSING",
      gatewayRef: result.id || null,
      serviceProvider: service,
      payerNumber: sanitizedPhone,
      updatedAt: Timestamp.now()
    });

    return NextResponse.json({ success: true, gatewayData: result });

  } catch (error: any) {
    console.error("[Payment] Fatal Gateway Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
