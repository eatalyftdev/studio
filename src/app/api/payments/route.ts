import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Universal Payment Processing Node.
 * Handles direct payments and credits via MeSomb.
 * Standardized to Node.js runtime for Admin SDK reliability.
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
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey || !config.secretKey) {
      return NextResponse.json({ success: false, error: "Gateway credentials incomplete." }, { status: 503 });
    }

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;
    const sanitizedPhone = payer.replace(/\D/g, '').slice(-9);

    // API Engine Subdomain (Bypasses WordPress Site)
    const endpoint = 'https://api.mesomb.com/api/v1.1/payment/collect/';
    
    console.log(`[Direct Payment] Initiating ${amount} XAF via ${service} for ${sanitizedPhone}`);

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: amount,
            service: service,
            payer: sanitizedPhone,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: txId
        })
    });

    console.log("[Direct Payment] Gateway HTTP Status:", response.status);
    const responseText = await response.text();
    console.log("[Direct Payment] MeSomb Raw Response:", responseText.substring(0, 500));

    let result;
    try {
        result = JSON.parse(responseText);
    } catch (e) {
        console.error("[Direct Payment] Gateway returned non-JSON response.");
        return NextResponse.json({ 
            success: false, 
            error: "Gateway returned HTML instead of API response. Verify endpoint subdomain.", 
            status: response.status
        }, { status: 502 });
    }

    if (!response.ok) {
        return NextResponse.json({ 
            success: false, 
            error: result.detail || result.message || "Gateway handshake rejected.",
            status: response.status
        }, { status: response.status });
    }

    // Record pending transaction via Admin SDK
    await transactionRef.set({
        id: txId,
        userId: userId,
        amount: amount,
        type: 'payment',
        status: 'pending',
        method: 'momo',
        service: service,
        serviceType: serviceType || 'Wallet Top-Up',
        details: details || `${serviceType} via ${service}`,
        transactionDate: Timestamp.now(),
        metadata: { payer: sanitizedPhone, nonce, gatewayId: result.id }
    });

    return NextResponse.json({ success: true, transactionId: txId, gatewayId: result.id });

  } catch (error: any) {
    console.error("[Direct Payment] Internal Failure:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
