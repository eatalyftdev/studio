import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FINAL_FAILURES = new Set(['FAILED', 'ERRORED', 'CANCELLED', 'CANCELED', 'EXPIRED', 'REVERSED']);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  let body: { bookingId?: string; paymentRequestId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const bookingId = String(body.bookingId ?? '').trim();
  const paymentRequestId = String(body.paymentRequestId ?? '').trim();
  if (!bookingId || !paymentRequestId) {
    return NextResponse.json({ error: 'BOOKING_AND_PAYMENT_REQUEST_REQUIRED' }, { status: 400 });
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
    const tripRef = db.collection('trips').doc(String(group.tripId ?? ''));
    const paymentRequestRef = db.collection('payment_requests').doc(paymentRequestId);
    const ticketRefs = ticketIds.map((id: string) => db.collection('bus').doc(id));

    const result = await db.runTransaction(async (tx) => {
      const [currentGroupSnap, tripSnap, paymentRequestSnap, ticketSnaps] = await Promise.all([
        tx.get(groupRef),
        tx.get(tripRef),
        tx.get(paymentRequestRef),
        Promise.all(ticketRefs.map((ref) => tx.get(ref))),
      ]);
      if (!currentGroupSnap.exists || !tripSnap.exists || !paymentRequestSnap.exists) {
        throw new Error('BOOKING_OR_PAYMENT_REQUEST_NOT_FOUND');
      }
      const currentGroup = currentGroupSnap.data()!;
      const paymentRequest = paymentRequestSnap.data()!;
      if (currentGroup.userId !== auth.decoded.uid) throw new Error('FORBIDDEN');
      if (currentGroup.paymentStatus === 'paid' || currentGroup.status === 'booked') {
        throw new Error('PAYMENT_ALREADY_SETTLED');
      }
      if (paymentRequest.userId !== auth.decoded.uid || paymentRequest.missionMetadata?.id !== bookingId) {
        throw new Error('PAYMENT_REQUEST_MISMATCH');
      }
      const paymentStatus = String(paymentRequest.status ?? '').toUpperCase();
      const paymentTrxID = String(paymentRequest.trxID ?? '').trim();
      if (paymentTrxID) {
        const paymentSnap = await tx.get(db.collection('payments').doc(paymentTrxID));
        const providerStatus = String(paymentSnap.data()?.status ?? '').toUpperCase();
        if (['SUCCESS', 'COMPLETED', 'PAID'].includes(providerStatus)) {
          throw new Error('PAYMENT_ALREADY_SETTLED');
        }
      }
      if (!FINAL_FAILURES.has(paymentStatus)) {
        throw new Error('PAYMENT_STILL_PENDING');
      }
      if (ticketSnaps.some((snap) => !snap.exists || snap.data()?.userId !== auth.decoded.uid)) {
        throw new Error('BOOKING_TICKETS_INVALID');
      }

      const now = FieldValue.serverTimestamp();
      for (let index = 0; index < ticketRefs.length; index += 1) {
        tx.update(ticketRefs[index], {
          status: 'cancelled',
          paymentStatus: 'failed',
          cancelReason: 'external_payment_failed',
          cancelledAt: now,
          updatedAt: now,
        });
      }
      tx.update(tripRef, {
        pendingSeats: FieldValue.arrayRemove(...seatNumbers),
        updatedAt: now,
      });
      tx.update(groupRef, {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancelledAt: now,
        updatedAt: now,
      });
      tx.set(paymentRequestRef, {
        settlementStatus: 'cancelled',
        cancelledAt: now,
      }, { merge: true });
      return { success: true };
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'BUS_BOOKING_CANCEL_FAILED';
    const status = message === 'FORBIDDEN' ? 403 : message === 'PAYMENT_STILL_PENDING' || message === 'PAYMENT_ALREADY_SETTLED' ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
