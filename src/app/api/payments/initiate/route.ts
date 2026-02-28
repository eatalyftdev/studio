
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { PaymentOperation } from '@hachther/mesomb';

/**
 * @fileOverview Hardened Payment Initiation Node.
 * Enforces Node.js runtime and utilizes the official MeSomb SDK protocol.
 * Synchronized with the EataSync financial core.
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
    
    // 1. Fetch Request Manifest
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();
    if (!pSnap.exists) {
        return NextResponse.json({ error: "Payment request not found in cluster." }, { status: 404 });
    }
    const paymentData = pSnap.data()!;
    const amount = paymentData.amount;

    // 2. Fetch Gateway Credentials
    const settingsSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = settingsSnap.data();

    if (!settingsSnap.exists || !config || !config.applicationKey || !config.accessKey || !config.secretKey) {
      console.error("[Payment] MeSomb credentials latent or incomplete.");
      return NextResponse.json({ error: "Gateway node offline. Configuration missing." }, { status: 503 });
    }

    // 3. Initialize MeSomb SDK Protocol
    const mesombClient = new PaymentOperation({
        applicationKey: config.applicationKey,
        accessKey: config.accessKey,
        secretKey: config.secretKey,
    });

    const sanitizedPhone = phoneNumber.replace(/\D/g, '').slice(-9);
    const nonce = `EATA_${paymentRequestId}`;
    
    console.log(`[Payment SDK] Initiating ${amount} XAF via ${service} for ${sanitizedPhone}`);

    // 4. Execute Handshake
    const response = await mesombClient.makeCollect({
        amount: amount,
        service: service,
        payer: sanitizedPhone,
        country: 'CM',
        currency: 'XAF',
        nonce: nonce,
        customer: {
            firstName: "EataLyft",
            lastName: "User",
            email: "support@eatalyft.com"
        }
    });

    if (!response.isOperationSuccess()) {
        console.error("[Payment SDK] Operation Rejected:", response.status);
        await paymentRef.update({ 
            status: "FAILED", 
            failureReason: response.status || "Gateway rejection.",
            updatedAt: Timestamp.now() 
        });
        return NextResponse.json({ 
            error: "Gateway handshake rejected.",
            status: response.status
        }, { status: 400 });
    }

    // 5. Update Request State
    await paymentRef.update({
      status: "PROCESSING",
      gatewayRef: response.transactionId || null,
      serviceProvider: service,
      payerNumber: sanitizedPhone,
      updatedAt: Timestamp.now()
    });

    return NextResponse.json({ 
        success: true, 
        transactionId: response.transactionId,
        status: response.status 
    });

  } catch (error: any) {
    console.error("[Payment] Fatal Gateway Node Failure:", error.message);
    return NextResponse.json({ error: "Internal Core Failure", detail: error.message }, { status: 500 });
  }
}
