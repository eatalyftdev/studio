
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { PaymentOperation } from '@hachther/mesomb';

/**
 * @fileOverview Universal Payment Processing Node.
 * Re-engineered to use the official MeSomb SDK for signed requests.
 * Synchronized with the EataSync national financial ledger.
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
    const settingsSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey || !config.secretKey) {
      return NextResponse.json({ success: false, error: "Gateway credentials incomplete." }, { status: 503 });
    }

    // 1. Initialize SDK Protocol
    const mesombClient = new PaymentOperation({
        applicationKey: config.applicationKey,
        accessKey: config.accessKey,
        secretKey: config.secretKey,
    });

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;
    const sanitizedPhone = payer.replace(/\D/g, '').slice(-9);

    console.log(`[Direct SDK] Processing ${amount} XAF via ${service} for user ${userId}`);

    // 2. Execute Transaction
    const response = await mesombClient.makeCollect({
        amount: amount,
        service: service,
        payer: sanitizedPhone,
        country: 'CM',
        currency: 'XAF',
        nonce: nonce,
        reference: txId
    });

    if (!response.isOperationSuccess()) {
        return NextResponse.json({ 
            success: false, 
            error: "Gateway handshake rejected.",
            status: response.status
        }, { status: 400 });
    }

    // 3. Record Pending Node via Admin SDK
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
        metadata: { 
            payer: sanitizedPhone, 
            nonce, 
            gatewayId: response.transactionId 
        }
    });

    return NextResponse.json({ 
        success: true, 
        transactionId: txId, 
        gatewayId: response.transactionId 
    });

  } catch (error: any) {
    console.error("[Direct Payment] Internal Failure:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
