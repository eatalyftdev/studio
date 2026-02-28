import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Hardened Payment Initiation Node.
 * Acts as a secure proxy between the client and the Railway payment cluster.
 * Synchronized with the EataSync financial registry.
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
    
    // 1. Fetch Request Manifest from Firestore (Internal Audit)
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();
    if (!pSnap.exists) {
        return NextResponse.json({ error: "Payment request manifest not found." }, { status: 404 });
    }
    const paymentData = pSnap.data()!;
    
    // 2. Delegate USSD Handshake to Railway
    // This uses the persistent Node.js environment provided by the user
    try {
        const railwayResult = await initiateRailwayPayment({
            paymentRequestId: paymentRequestId,
            userId: paymentData.userId,
            amount: paymentData.amount,
            phoneNumber: phoneNumber,
            service: service,
            serviceType: paymentData.details || 'Service Payment',
            missionId: paymentData.missionMetadata?.id || paymentRequestId
        });

        // 3. Synchronize Internal Node State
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
    console.error("[Payment API] Fatal Core Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
