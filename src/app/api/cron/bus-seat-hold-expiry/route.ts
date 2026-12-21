import { NextRequest, NextResponse } from 'next/server';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Releases unpaid bus seat holds. The ticket and trip updates are committed
 * in one Firestore transaction so an expiry racing a successful payment
 * cannot release a paid seat.
 */
export async function GET(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!expected || supplied !== expected) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'FIRESTORE_UNAVAILABLE' }, { status: 503 });

  const now = Timestamp.now();
  const expired = await db.collection('bus')
    .where('paymentStatus', '==', 'pending')
    .where('holdExpiresAt', '<=', now)
    .limit(250)
    .get();

  let released = 0;
  for (const candidate of expired.docs) {
    const ticket = candidate.data();
    const tripId = String(ticket.tripId || '');
    const seatNumber = String(ticket.seatNumber || '');
    if (!tripId || !seatNumber) continue;

    const tripRef = db.collection('trips').doc(tripId);
    const didRelease = await db.runTransaction(async tx => {
      const [ticketSnap, tripSnap] = await Promise.all([tx.get(candidate.ref), tx.get(tripRef)]);
      if (!ticketSnap.exists || !tripSnap.exists) return false;
      const current = ticketSnap.data()!;
      const expiry = current.holdExpiresAt as Timestamp | undefined;
      if (current.paymentStatus !== 'pending' || current.bookingStatus !== 'pending' ||
          !expiry || expiry.toMillis() > Date.now()) return false;

      const trip = tripSnap.data()!;
      const bookedSeats: string[] = Array.isArray(trip.bookedSeats) ? trip.bookedSeats : [];
      const pendingSeats: string[] = Array.isArray(trip.pendingSeats) ? trip.pendingSeats : [];
      if (bookedSeats.includes(seatNumber)) {
        tx.update(candidate.ref, { bookingStatus: 'expired_conflict', updatedAt: now });
        return false;
      }
      tx.update(tripRef, {
        pendingSeats: FieldValue.arrayRemove(seatNumber),
        updatedAt: now,
      });
      tx.update(candidate.ref, {
        bookingStatus: 'expired',
        paymentStatus: 'expired',
        status: 'expired',
        expiredAt: now,
        updatedAt: now,
      });
      return pendingSeats.includes(seatNumber);
    });
    if (didRelease) released += 1;
  }

  return NextResponse.json({ success: true, scanned: expired.size, released });
}
