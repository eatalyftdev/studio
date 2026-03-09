import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { initiateRailwayPayment } from '@/lib/payment';

/**
 * @fileOverview Universal Payment Processing Node.
 * Re-engineered to delegate the MeSomb protocol to the Railway microservice.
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
    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;

    // 0. Create a payment request manifest (required by /api/payments/initiate)
    await db.collection('payment_requests').doc(txId).set({
        userId,
        amount,
        type: serviceType ? 'SERVICE' : 'TOPUP',
        status: 'PENDING',
        details: details || `${serviceType || 'Wallet Top-Up'} via ${service}`,
        missionMetadata: serviceType ? { type: serviceType, id: txId } : null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
    }, { merge: true });

    // 1. Dispatch Handshake to the payment initiation route (delegates to microservice)
    try {
        const railwayResult = await initiateRailwayPayment({
            paymentRequestId: txId,
            userId: userId,
            amount: amount,
            phoneNumber: payer,
            service: service,
            serviceType: serviceType || 'Wallet Top-Up',
            missionId: txId
        });

        // 2. Record Pending Node via Admin SDK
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
                payer: payer.replace(/\D/g, '').slice(-9), 
                gatewayId: railwayResult.data?.transactionId 
            }
        });

        return NextResponse.json({ 
            success: true, 
            transactionId: txId, 
            gatewayId: railwayResult.data?.transactionId 
        });

    } catch (railwayError: any) {
        return NextResponse.json({ 
            success: false, 
            error: "Railway gateway handshake rejected.",
            detail: railwayError.message
        }, { status: 502 });
    }

  } catch (error: any) {
    console.error("[Direct Payment] Internal Failure:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
