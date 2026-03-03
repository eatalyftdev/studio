
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { PaymentOperation } from '@hachther/mesomb';
import { v4 as uuidv4 } from 'uuid';

/**
 * @fileOverview Universal Payment Initiation Node (Vercel Native).
 * Implements the 2% Protocol Fee and High-Integrity Ledger Recording.
 * Optimized for serverless execution.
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
    
    // 1. Audit Request Manifest
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();
    
    if (!pSnap.exists) {
        return NextResponse.json({ error: "Payment manifest node not found." }, { status: 404 });
    }
    
    const paymentData = pSnap.data()!;

    // 🛡️ IDEMPOTENCY GUARD
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ error: "Manifest already settled.", status: "SUCCESS" }, { status: 409 });
    }

    // 💰 CALCULATE 2% PROTOCOL FEE (Deposit Rule)
    // Enforce numeric safety to avoid string concatenation
    const netAmount = Number(paymentData.amount || 0);
    const protocolFee = Math.ceil(netAmount * 0.02);
    const totalToCharge = netAmount + protocolFee;

    // 2. Fetch Gateway Credentials from Registry
    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();

    if (!config?.applicationKey || !config?.accessKey || !config?.secretKey) {
        return NextResponse.json({ error: "Gateway credentials not configured." }, { status: 500 });
    }

    const mesomb = new PaymentOperation({
      applicationKey: config.applicationKey,
      accessKey: config.accessKey,
      secretKey: config.secretKey,
    });

    // 3. Initialize Ledger Entry (PRE-PAYMENT RECORDING)
    const transactionRef = db.collection('transactions').doc(paymentRequestId);
    await transactionRef.set({
        id: paymentRequestId,
        userId: paymentData.userId,
        amount: netAmount,
        fee: protocolFee,
        totalAmount: totalToCharge,
        type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
        status: 'pending',
        details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Automated Wallet Top-Up' : 'Service Settlement'),
        serviceType: paymentData.missionMetadata?.type || 'Top-Up',
        method: 'momo',
        reference: paymentRequestId, // MATCHED TO FIRESTORE DOC ID
        transactionDate: Timestamp.now(),
        updatedAt: Timestamp.now()
    }, { merge: true });
    
    // Update Request with Final Totals
    await paymentRef.update({
        fee: protocolFee,
        totalToCharge: totalToCharge,
        updatedAt: Timestamp.now()
    });

    // 4. Execute SDK Handshake
    try {
        const response = await mesomb.makeCollect({
            payer: phoneNumber,
            amount: totalToCharge,
            service: service, // MTN or ORANGE
            currency: "XAF",
            country: "CM",
            nonce: uuidv4(),
            reference: paymentRequestId, // CORRELATION NODE
            description: `EataLyft ${paymentData.missionMetadata?.type || 'Hub'} Settlement`,
        });

        await paymentRef.update({
            status: "PROCESSING",
            gatewayRef: response.transactionId || null,
            updatedAt: Timestamp.now()
        });

        return NextResponse.json({ 
            success: true, 
            transactionId: response.transactionId,
            status: "PROMPTED" 
        });

    } catch (gatewayError: any) {
        console.error("[MeSomb SDK] Handshake Rejected:", gatewayError.message);
        
        const batch = db.batch();
        batch.update(paymentRef, { status: "FAILED", failureReason: gatewayError.message, updatedAt: Timestamp.now() });
        batch.update(transactionRef, { status: 'failed', error: gatewayError.message, updatedAt: Timestamp.now() });
        await batch.commit();

        return NextResponse.json({ error: "Gateway handshake rejected.", detail: gatewayError.message }, { status: 502 });
    }

  } catch (error: any) {
    console.error("[Payment API] Fatal Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
