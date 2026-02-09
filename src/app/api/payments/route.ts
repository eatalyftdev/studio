import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Secure payment initiation node.
 * Uses Admin SDK to fetch gateway credentials and record pending transactions
 * without exposing sensitive keys to the client or rules.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { userId, payer, amount, service, serviceType, details, metadata } = await request.json();

    if (!userId || !payer || !amount || !service) {
      return NextResponse.json({ success: false, error: "Missing required parameters." }, { status: 400 });
    }

    const db = getDb();
    
    // 1. Fetch MeSomb Credentials via privileged Admin SDK
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      console.error("MeSomb: Payment gateway node not found or uninitialized.");
      return NextResponse.json({ success: false, error: "Payment gateway not configured." }, { status: 500 });
    }

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;

    // 2. Initiate MeSomb Collection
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

    const result = await response.json();

    if (response.status !== 200) {
        throw new Error(result.detail || result.message || "Gateway rejected the request.");
    }

    // 3. Record Pending Transaction in Ledger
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
        // Embed mission IDs for the webhook activator
        rideId: metadata?.rideId || null,
        parcelId: metadata?.parcelId || null,
        orderId: metadata?.orderId || null,
        tripId: metadata?.tripId || null,
        seats: metadata?.seats || null,
        promoId: metadata?.promoId || null,
        discount: metadata?.discount || 0,
        metadata: { payer, nonce }
    });

    return NextResponse.json({ success: true, transactionId: txId });

  } catch (error: any) {
    console.error("Payment Initiation Failure:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}