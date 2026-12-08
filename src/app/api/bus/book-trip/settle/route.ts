import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUCCESS_STATES = new Set(['SUCCESS', 'COMPLETED', 'PAID']);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  let body: { bookingId?: string; paymentRequestId?: string; trxID?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const bookingId = String(body.bookingId ?? '').trim();
  const paymentRequestId = String(body.paymentRequestId ?? '').trim();
  const trxID = String(body.trxID ?? '').trim();
  if (!bookingId || !paymentRequestId || !trxID) {
    return NextResponse.json({ error: 'BOOKING_PAYMENT_REFERENCES_REQUIRED' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  try {
    const firstTicket = await db.collection('bus').doc(bookingId).get();
    if (!firstTicket.exists || firstTicket.data()?.userId !== auth.decoded.uid) {
      return NextResponse.json({ error: 'BOOKING_NOT_FOUND' }, { status: 404 });
    }
    const bookingGroupId = String(firstTicket.data()?.bookingGroupId ?? '');
    if (!bookingGroupId) return NextResponse.json({ error: 'BOOKING_GROUP_MISSING' }, { status: 409 });

    const groupRef = db.collection('bus_bookings').doc(bookingGroupId);
    const groupOutside = await groupRef.get();
    if (!groupOutside.exists || groupOutside.data()?.userId !== auth.decoded.uid) {
      return NextResponse.json({ error: 'BOOKING_NOT_FOUND' }, { status: 404 });
    }
    const group = groupOutside.data()!;
    const ticketIds = Array.isArray(group.ticketIds) ? group.ticketIds.map(String) : [];
    const seatNumbers = Array.isArray(group.seatNumbers) ? group.seatNumbers.map(String) : [];
    const agencyId = String(group.agencyId ?? '');
    const tripId = String(group.tripId ?? '');
    const platformUid = process.env.ADMIN_UID || '';
    const fareAmount = Number(group.fareAmount);
    const bookingFeeAmount = Number(group.bookingFeeAmount);
    const totalCharge = Number(group.totalCharge);

    if (!ticketIds.length || !seatNumbers.length || !agencyId || !tripId || !platformUid) {
      return NextResponse.json({ error: 'BOOKING_SETTLEMENT_CONFIGURATION_INVALID' }, { status: 409 });
    }
    if (
      !Number.isSafeInteger(fareAmount) ||
      !Number.isSafeInteger(bookingFeeAmount) ||
      !Number.isSafeInteger(totalCharge) ||
      bookingFeeAmount !== seatNumbers.length * 200 ||
      totalCharge !== fareAmount + bookingFeeAmount
    ) {
      return NextResponse.json({ error: 'BOOKING_PRICE_SNAPSHOT_INVALID' }, { status: 409 });
    }

    const paymentRequestRef = db.collection('payment_requests').doc(paymentRequestId);
    const paymentRef = db.collection('payments').doc(trxID);
    const tripRef = db.collection('trips').doc(tripId);
    const agencyWalletRef = db.collection('wallets').doc(agencyId);
    const platformWalletRef = db.collection('wallets').doc(platformUid);
    const ticketRefs = ticketIds.map((id: string) => db.collection('bus').doc(id));

    const result = await db.runTransaction(async (tx) => {
      const [groupSnap, paymentRequestSnap, paymentSnap, tripSnap, agencyWalletSnap, platformWalletSnap, ticketSnaps] = await Promise.all([
        tx.get(groupRef),
        tx.get(paymentRequestRef),
        tx.get(paymentRef),
        tx.get(tripRef),
        tx.get(agencyWalletRef),
        tx.get(platformWalletRef),
        Promise.all(ticketRefs.map((ref) => tx.get(ref))),
      ]);

      if (!groupSnap.exists || !tripSnap.exists) throw new Error('BOOKING_OR_TRIP_NOT_FOUND');
      const currentGroup = groupSnap.data()!;
      if (currentGroup.userId !== auth.decoded.uid) throw new Error('FORBIDDEN');
      if (currentGroup.paymentStatus === 'paid' || currentGroup.status === 'booked') {
        return { success: true, alreadySettled: true };
      }
      if (currentGroup.paymentMethod !== 'momopay' || currentGroup.paymentStatus !== 'pending') {
        throw new Error('BOOKING_NOT_PENDING_EXTERNAL_PAYMENT');
      }
      if (!paymentRequestSnap.exists || !paymentSnap.exists) throw new Error('PAYMENT_NOT_VERIFIED');

      const paymentRequest = paymentRequestSnap.data()!;
      const payment = paymentSnap.data()!;
      const requestStatus = String(paymentRequest.status ?? '').toUpperCase();
      const paymentStatus = String(payment.status ?? '').toUpperCase();
      if (!SUCCESS_STATES.has(requestStatus) || !SUCCESS_STATES.has(paymentStatus)) {
        throw new Error('PAYMENT_NOT_VERIFIED');
      }
      if (
        paymentRequest.userId !== auth.decoded.uid ||
        paymentRequest.missionMetadata?.id !== bookingId ||
        String(paymentRequest.trxID ?? trxID) !== trxID ||
        Number(paymentRequest.amount ?? paymentRequest.totalAmount) !== totalCharge
      ) {
        throw new Error('PAYMENT_REQUEST_MISMATCH');
      }
      if (payment.userId && payment.userId !== auth.decoded.uid) {
        throw new Error('PAYMENT_OWNER_MISMATCH');
      }
      if (ticketSnaps.some((snap) => !snap.exists || snap.data()?.userId !== auth.decoded.uid)) {
        throw new Error('BOOKING_TICKETS_INVALID');
      }

      const trip = tripSnap.data()!;
      const agencyBalance = Number(agencyWalletSnap.data()?.balance ?? 0);
      const platformBalance = Number(platformWalletSnap.data()?.balance ?? 0);
      const now = FieldValue.serverTimestamp();

      tx.set(agencyWalletRef, {
        balance: agencyBalance + fareAmount,
        currency: 'XAF',
        updatedAt: now,
        ...(agencyWalletSnap.exists ? {} : { createdAt: now }),
      }, { merge: true });
      tx.set(platformWalletRef, {
        balance: platformBalance + bookingFeeAmount,
        currency: 'XAF',
        updatedAt: now,
        ...(platformWalletSnap.exists ? {} : { createdAt: now }),
      }, { merge: true });
      tx.set(db.collection('users').doc(agencyId), {
        'wallet.balance': FieldValue.increment(fareAmount),
      }, { merge: true });
      tx.set(db.collection('users').doc(platformUid), {
        'wallet.balance': FieldValue.increment(bookingFeeAmount),
      }, { merge: true });

      const customerTxRef = db.collection('transactions').doc(`bus-customer-${bookingGroupId}`);
      const agencyTxRef = db.collection('transactions').doc(`bus-agency-${bookingGroupId}`);
      const platformTxRef = db.collection('transactions').doc(`bus-platform-${bookingGroupId}`);
      tx.create(customerTxRef, {
        userId: auth.decoded.uid,
        type: 'bus_ticket_payment',
        amount: -totalCharge,
        farePaid: fareAmount,
        bookingFeePaid: bookingFeeAmount,
        currency: 'XAF',
        paymentMethod: 'maviance',
        providerReference: trxID,
        bookingGroupId,
        status: 'completed',
        createdAt: now,
      });
      tx.create(agencyTxRef, {
        userId: agencyId,
        type: 'bus_ticket_sale_credit',
        amount: fareAmount,
        currency: 'XAF',
        bookingGroupId,
        providerReference: trxID,
        status: 'completed',
        createdAt: now,
      });
      tx.create(platformTxRef, {
        userId: platformUid,
        type: 'bus_platform_fee_credit',
        amount: bookingFeeAmount,
        currency: 'XAF',
        bookingGroupId,
        providerReference: trxID,
        status: 'completed',
        createdAt: now,
      });
      tx.set(db.collection('users').doc(auth.decoded.uid).collection('transactions').doc(customerTxRef.id), {
        userId: auth.decoded.uid,
        type: 'bus_ticket_payment',
        amount: -totalCharge,
        farePaid: fareAmount,
        bookingFeePaid: bookingFeeAmount,
        currency: 'XAF',
        bookingGroupId,
        status: 'completed',
        transactionDate: now,
      });
      tx.set(db.collection('users').doc(agencyId).collection('transactions').doc(agencyTxRef.id), {
        userId: agencyId,
        type: 'bus_ticket_sale_credit',
        amount: fareAmount,
        currency: 'XAF',
        bookingGroupId,
        status: 'completed',
        transactionDate: now,
      });
      tx.set(db.collection('users').doc(platformUid).collection('transactions').doc(platformTxRef.id), {
        userId: platformUid,
        type: 'bus_platform_fee_credit',
        amount: bookingFeeAmount,
        currency: 'XAF',
        bookingGroupId,
        status: 'completed',
        transactionDate: now,
      });

      const journalId = `bus-${bookingGroupId}`;
      const ledger = db.collection('financial_ledger');
      tx.create(ledger.doc(`${journalId}-maviance-debit`), {
        journalId,
        accountType: 'maviance_clearing',
        accountId: 'eatalyft',
        direction: 'debit',
        amountXaf: totalCharge,
        currency: 'XAF',
        service: 'bus_ticket',
        reference: bookingGroupId,
        providerReference: trxID,
        createdAt: now,
      });
      tx.create(ledger.doc(`${journalId}-agency-credit`), {
        journalId,
        accountType: 'agency_wallet',
        accountId: agencyId,
        direction: 'credit',
        amountXaf: fareAmount,
        currency: 'XAF',
        service: 'bus_ticket',
        reference: bookingGroupId,
        providerReference: trxID,
        createdAt: now,
      });
      tx.create(ledger.doc(`${journalId}-platform-credit`), {
        journalId,
        accountType: 'platform_wallet',
        accountId: platformUid,
        direction: 'credit',
        amountXaf: bookingFeeAmount,
        currency: 'XAF',
        service: 'bus_ticket',
        reference: bookingGroupId,
        providerReference: trxID,
        createdAt: now,
      });

      for (let index = 0; index < ticketRefs.length; index += 1) {
        tx.update(ticketRefs[index], {
          status: 'booked',
          paymentStatus: 'paid',
          paymentMethod: 'maviance',
          paymentReference: trxID,
          platformFeeSettled: true,
          paidAt: now,
          updatedAt: now,
        });
      }

      tx.update(tripRef, {
        bookedSeats: FieldValue.arrayUnion(...seatNumbers),
        pendingSeats: FieldValue.arrayRemove(...seatNumbers),
        occupancy: FieldValue.increment(seatNumbers.length),
        updatedAt: now,
      });
      tx.update(groupRef, {
        status: 'booked',
        paymentStatus: 'paid',
        paymentReference: trxID,
        paidAt: now,
        updatedAt: now,
      });
      tx.set(paymentRequestRef, {
        settlementStatus: 'settled',
        settledAt: now,
        settledBy: auth.decoded.uid,
      }, { merge: true });

      return { success: true, alreadySettled: false };
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'BUS_SETTLEMENT_FAILED';
    const status = message === 'FORBIDDEN' ? 403 : message === 'PAYMENT_NOT_VERIFIED' ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
