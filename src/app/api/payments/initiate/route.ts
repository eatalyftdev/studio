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
    
    // 1. Diagnostic Privilege Ping (Rules Bypass Verification)
    try {
        await db.collection("admin_test").doc("ping").set({
            lastPing: Timestamp.now(),
            status: "SUCCESS",
            node: "initiation_node"
        });
        console.log("[Admin SDK] Diagnostic: SUCCESS. SDK is operating with privileged authority.");
    } catch (e: any) {
        console.error("[Admin SDK] Diagnostic: FAILED. Check Vercel Env Vars and IAM roles.", e.message);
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
    
    console.log(`[Payment] Dialing MeSomb: ${sanitizedPhone} | Service: ${service} | Nonce: ${nonce}`);
    console.log(`[Payment] Headers: App=${config.applicationKey.substring(0,5)}... Merch=${config.accessKey.substring(0,5)}... Token=${config.secretKey.substring(0,5)}...`);

    // 4. Execute Handshake with JSON Enforcement
    const endpoint = "https://mesomb.com/api/v1.1/payment/collect/";
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json', // CRITICAL: Forces MeSomb to return JSON instead of HTML 404s
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: 100, // For test, or use data.amount if available in snap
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
        console.error("[Payment] Gateway protocol failure. Non-JSON received.");
        return NextResponse.json({ 
            error: "Gateway protocol mismatch", 
            detail: responseText.substring(0, 500) 
        }, { status: 502 });
    }

    if (!response.ok) {
        return NextResponse.json({ 
            error: result.detail || result.message || "Gateway handshake rejected.",
            code: result.code || "UNKNOWN_GATEWAY_ERROR"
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
    console.error("[Payment] Fatal Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
