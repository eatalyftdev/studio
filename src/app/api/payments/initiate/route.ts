import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Universal Payment Proxy Node.
 * Re-engineered for "Source of Truth" architecture.
 * Records the transaction in Firestore BEFORE initiating the gateway handshake.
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

    // 🛡️ DUPLICATE PROTECTION
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ error: "Manifest already settled.", status: "SUCCESS" }, { status: 409 });
    }
    
    if (paymentData.status === 'PROCESSING') {
        const lastUpdate = paymentData.updatedAt?.toMillis() || 0;
        if (Date.now() - lastUpdate < 30000) {
            return NextResponse.json({ error: "Handshake in progress. Check your handset.", status: "PROCESSING" }, { status: 429 });
        }
    }

    // 2. Initialize Ledger Entry (PRE-PAYMENT RECORDING)
    const transactionRef = db.collection('transactions').doc(paymentRequestId);
    await transactionRef.set({
        id: paymentRequestId,
        userId: paymentData.userId,
        amount: paymentData.amount,
        type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
        status: 'pending',
        details: paymentData.details || 'Ecosystem Settlement',
        serviceType: paymentData.missionMetadata?.type || 'Top-Up',
        method: 'momo',
        reference: paymentRequestId,
        transactionDate: Timestamp.now(),
        updatedAt: Timestamp.now()
    }, { merge: true });
    
    // 3. Delegate to Centralized Railway Engine
    try {
        const railwayResult = await initiateRailwayPayment({
            paymentRequestId: paymentRequestId,
            userId: paymentData.userId,
            amount: paymentData.amount,
            phoneNumber: phoneNumber,
            service: service,
            serviceType: paymentData.type === 'TOPUP' ? 'Wallet' : (paymentData.missionMetadata?.type || 'Service'),
            missionId: paymentData.missionMetadata?.id || paymentRequestId
        });

        // 4. Update Sync State
        await paymentRef.update({
            status: "PROCESSING",
            gatewayRef: railwayResult.data?.transactionId || null,
            payerNumber: phoneNumber,
            updatedAt: Timestamp.now()
        });

        return NextResponse.json({ 
            success: true, 
            transactionId: railwayResult.data?.transactionId,
            status: "PROMPTED" 
        });

    } catch (railwayError: any) {
        console.error("[Railway Proxy] Handshake Rejected:", railwayError.message);
        
        const batch = db.batch();
        batch.update(paymentRef, { status: "FAILED", failureReason: railwayError.message, updatedAt: Timestamp.now() });
        batch.update(transactionRef, { status: 'failed', error: railwayError.message, updatedAt: Timestamp.now() });
        await batch.commit();

        return NextResponse.json({ error: "Gateway handshake rejected.", detail: railwayError.message }, { status: 502 });
    }

  } catch (error: any) {
    console.error("[Payment API] Fatal Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
