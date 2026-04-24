import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { collectPayment } from '@/lib/mesomb-client';
import { withAuth } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Payment Initiation Node
 * Validates the payment manifest, applies the protocol fee, then delegates
 * collection to the EataLyft Payment Microservice (https://mesomb.eatalyft.cm).
 * Updates Firestore synchronously so the checkout listener fires immediately.
 */
export const POST = withAuth(async (request, decoded) => {
  const callerUid = decoded.uid;

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON format." }, { status: 400 });
    }
    const { paymentRequestId, phoneNumber, service } = body;

    // Step 6: Validate Payload Structure
    if (!paymentRequestId || !phoneNumber || !service) {
      return NextResponse.json({ error: "Missing required parameters (paymentRequestId, phoneNumber, service)." }, { status: 400 });
    }

    // Ensure phone number is present and amount (from record later) is validated
    if (phoneNumber.length < 9) {
      return NextResponse.json({ error: "Invalid phone number format." }, { status: 400 });
    }

    const db = getDb();

    // 1. Load payment manifest
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
      return NextResponse.json({ error: "Payment manifest not found." }, { status: 404 });
    }

    const paymentData = pSnap.data()!;

    // Ownership check: ensure the caller owns this payment request
    if (paymentData.userId !== callerUid) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Access denied to this payment request.' }, { status: 403 });
    }

    // Idempotency guard
    if (paymentData.status === 'SUCCESS') {
      return NextResponse.json({ error: "Payment already settled.", status: "SUCCESS" }, { status: 409 });
    }

    // 2. Apply 3% protocol fee
    const netAmount = Number(paymentData.amount || 0);
    const protocolFee = Math.ceil(netAmount * 0.03);
    const totalToCharge = netAmount + protocolFee;

    // 3. Create pending transaction record (will be updated when microservice responds)
    const transactionRef = db.collection('transactions').doc(paymentRequestId);
    await transactionRef.set({
      id: paymentRequestId,
      userId: paymentData.userId,
      amount: netAmount,
      fee: protocolFee,
      totalAmount: totalToCharge,
      type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
      status: 'pending',
      details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
      serviceType: paymentData.missionMetadata?.type || 'Top-Up',
      method: 'momo',
      reference: paymentRequestId,
      transactionDate: Timestamp.now(),
      updatedAt: Timestamp.now()
    }, { merge: true });

    await paymentRef.update({
      fee: protocolFee,
      totalToCharge,
      reference: paymentRequestId,
      status: 'PROCESSING',
      updatedAt: Timestamp.now()
    });

    // 4. Delegate to the payment microservice
    // mode: "synchronous" — microservice waits for USSD confirmation before returning
    const serviceType: string = paymentData.missionMetadata?.type || 'Wallet';

    const msResult = await collectPayment({
      phone: phoneNumber,
      amount: totalToCharge,
      service: service as 'MTN' | 'ORANGE',
      type: serviceType,
      userId: paymentData.userId,
      mode: 'synchronous',
    });

    // 5. Handle microservice response
    if (!msResult.success) {
      const errMsg = msResult.error || msResult.message || 'Microservice rejected payment';
      console.error("[EataPay] Payment failed:", errMsg);

      const errLower = errMsg.toLowerCase();
      const reason =
        errLower.includes('insufficient') || errLower.includes('balance') ? 'INSUFFICIENT_FUNDS' :
        errLower.includes('cancel') ? 'USER_CANCELLED' :
        errLower.includes('timeout') ? 'TIMEOUT' :
        errLower.includes('blocked') || errLower.includes('cloudflare') ? 'MICROSERVICE_ERROR' :
        'MICROSERVICE_ERROR';

      const batch = db.batch();
      batch.update(paymentRef, { status: 'FAILED', failureReason: errMsg, failureReason_code: reason, updatedAt: Timestamp.now() });
      batch.update(transactionRef, { status: 'failed', error: errMsg, updatedAt: Timestamp.now() });
      await batch.commit();

      return NextResponse.json({ error: "Payment rejected.", detail: errMsg, reason }, { status: 502 });
    }

    // 6. Payment succeeded — update Firestore immediately
    const msRef = msResult.reference || msResult.transactionId || paymentRequestId;
    const msStatus = (msResult.status || '').toUpperCase();
    const succeeded = ['SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'PAID'].includes(msStatus) || msResult.success === true;

    const finalStatus = succeeded ? 'SUCCESS' : 'PROCESSING';
    const txStatus   = succeeded ? 'success'  : 'processing';

    const batch = db.batch();

    batch.update(paymentRef, {
      status: finalStatus,
      gatewayRef: msRef,
      updatedAt: Timestamp.now(),
      ...(succeeded ? { completedAt: Timestamp.now() } : {})
    });

    batch.update(transactionRef, {
      status: txStatus,
      gatewayRef: msRef,
      updatedAt: Timestamp.now()
    });

    // 7. Wallet top-up — credit balance immediately on success
    if (succeeded && (paymentData.type === 'TOPUP' || serviceType === 'Wallet')) {
      const walletRef = db.collection('wallets').doc(paymentData.userId);
      batch.set(
        walletRef,
        {
          balance: FieldValue.increment(netAmount),
          updatedAt: Timestamp.now()
        },
        { merge: true }
      );
    }

    // 8. Mark mission as paid and activate on success (mirrors wallet payment flow)
    if (succeeded && paymentData.missionMetadata) {
      const { type: mType, id: mId } = paymentData.missionMetadata;
      const collMap: Record<string, string> = {
        Ride: 'rides', Parcel: 'parcels', Food: 'food_orders',
        Bus: 'bus', Handyman: 'handyman_jobs', Nanny: 'nanny_jobs'
      };
      // Status transitions match wallet payment flow so missions become searchable/actionable
      const statusMap: Record<string, string> = {
        Ride: 'searching', Parcel: 'requested', Food: 'pending',
        Bus: 'booked', Handyman: 'requested', Nanny: 'requested'
      };
      const missionCol = collMap[mType];
      if (missionCol && mId) {
        const missionUpdate: { paymentStatus: string; updatedAt: ReturnType<typeof Timestamp.now>; status?: string } = {
          paymentStatus: 'paid',
          updatedAt: Timestamp.now()
        };
        const newStatus = statusMap[mType];
        if (newStatus) missionUpdate.status = newStatus;
        batch.update(db.collection(missionCol).doc(mId), missionUpdate);
      }
    }

    await batch.commit();

    return NextResponse.json({
      success: true,
      transactionId: msRef,
      reference: msRef,
      status: finalStatus
    });

  } catch (error) {
    return NextResponse.json({ error: "Internal failure." }, { status: 500 });
  }
}, { 
  rateLimitConfig: { max: 10, windowMs: 60_000 }
});
