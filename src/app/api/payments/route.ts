import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Standard Payment Lifecycle Node.
 * Bypasses client rules to record pending transactions via Admin SDK.
 * Standardized to Node.js runtime for Vercel production stability.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { userId, payer, amount, service, serviceType, details, metadata } = await request.json();

    if (!userId || !payer || !amount || !service) {
      return NextResponse.json({ success: false, error: "Missing required parameters." }, { status: 400 });
    }

    const db = getDb();
    if (!db) throw new Error("Admin SDK Offline.");
    
    // 1. Fetch Credentials via privileged layer
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      return NextResponse.json({ success: false, error: "Gateway node offline." }, { status: 500 });
    }

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;

    // 2. Initiate MeSomb Handshake
    const response = await fetch('https://mesomb.com/api/v1.1/payment/collect/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: amount,
            service: service,
            payer: payer,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: `EataPay_${txId.substring(0, 5)}`
        })
    });

    const responseText = await response.text();
    console.log("[Payment] MeSomb Raw Response (Direct):", responseText);

    let result;
    try {
        result = JSON.parse(responseText);
    } catch (e) {
        return NextResponse.json({ 
            success: false, 
            error: "Gateway returned HTML error page instead of JSON.", 
            detail: responseText.substring(0, 200) 
        }, { status: 502 });
    }

    if (response.status !== 200) {
        throw new Error(result.detail || result.message || "Gateway handshake rejected.");
    }

    // 3. Commit Pending Ledger Entry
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
        metadata: { payer, nonce }
    });

    return NextResponse.json({ success: true, transactionId: txId });

  } catch (error: any) {
    console.error("[Payment] Initiation Node Failure:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
