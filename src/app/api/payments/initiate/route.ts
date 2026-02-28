
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Universal Payment Proxy Node.
 * Delegates USSD handshakes to the Railway payment cluster.
 * Synchronized with the EataSync financial manifest registry.
 * Features duplicate manifest protection and Initiation Failure Audit.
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

    // 🛡️ DUPLICATE PROTECTION: Verify terminal state before handshake
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ error: "Mission manifest already settled.", status: "SUCCESS" }, { status: 409 });
    }
    
    if (paymentData.status === 'PROCESSING') {
        // Optional: Allow retries if the user really intended to restart, 
        // but for high-fidelity security, we block rapid concurrent requests.
        const lastUpdate = paymentData.updatedAt?.toMillis() || 0;
        const now = Date.now();
        // Block if request was updated less than 30 seconds ago
        if (now - lastUpdate < 30000) {
            return NextResponse.json({ error: "Transaction handshake in progress. Please check your handset.", status: "PROCESSING" }, { status: 429 });
        }
    }
    
    // 2. Delegate to Centralized Railway Engine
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

        // 3. Update Sync State: Lock node into PROCESSING
        await paymentRef.update({
            status: "PROCESSING",
            gatewayRef: railwayResult.data?.transactionId || null,
            serviceProvider: service,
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
        
        // Mark payment request as FAILED
        batch.update(paymentRef, { 
            status: "FAILED", 
            failureReason: railwayError.message,
            updatedAt: Timestamp.now() 
        });

        // Record initiation failure in the global ledger
        const transactionRef = db.collection('transactions').doc();
        const txData = {
            id: transactionRef.id,
            userId: paymentData.userId,
            amount: paymentData.amount,
            type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
            status: 'failed',
            details: `INITIATION FAILED: ${paymentData.details || 'System Settlement'}`,
            serviceType: paymentData.missionMetadata?.type || 'Top-Up',
            method: 'momo',
            transactionDate: Timestamp.now(),
            reference: paymentRequestId,
            error: railwayError.message
        };
        batch.set(transactionRef, txData);

        // Mirror to user sub-collection for transparency
        const subTxRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(transactionRef.id);
        batch.set(subTxRef, {
            id: transactionRef.id,
            amount: paymentData.amount,
            type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
            status: 'failed',
            details: `INITIATION FAILED: ${paymentData.details || 'System Settlement'}`,
            serviceType: paymentData.missionMetadata?.type || 'Top-Up',
            transactionDate: Timestamp.now(),
        });

        await batch.commit();

        return NextResponse.json({ 
            error: "Railway gateway handshake rejected.",
            detail: railwayError.message
        }, { status: 502 });
    }

  } catch (error: any) {
    console.error("[Payment API] Fatal Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
