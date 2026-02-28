import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Universal Payment Proxy Node.
 * Delegates USSD handshakes to the Railway payment cluster.
 * Synchronized with the EataSync financial manifest registry.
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

        // 3. Update Sync State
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
        await paymentRef.update({ 
            status: "FAILED", 
            failureReason: railwayError.message,
            updatedAt: Timestamp.now() 
        });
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
