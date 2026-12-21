import { getAdminFirestore } from '@/lib/firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export async function settleBusWalletBooking(input: {
  bookingId: string;
  passengerUid: string;
  agencyUid: string;
  tripId: string;
  ticketIds: string[];
  seatNumbers: string[];
  farePerSeatMinor: number;
  platformFeePerSeatMinor?: number;
}) {
  const db = getAdminFirestore();
  if (!db) throw new Error('FIRESTORE_UNAVAILABLE');
  const feePerSeat = input.platformFeePerSeatMinor ?? 20_000; // XAF 200 in minor units
  if (!Number.isSafeInteger(input.farePerSeatMinor) || input.farePerSeatMinor <= 0) throw new Error('INVALID_BUS_FARE');
  if (!input.ticketIds.length || input.ticketIds.length !== input.seatNumbers.length) throw new Error('INVALID_BUS_TICKETS');
  if (input.passengerUid === input.agencyUid) throw new Error('INVALID_BUS_AGENCY');
  const fareTotal = input.farePerSeatMinor * input.ticketIds.length;
  const feeTotal = feePerSeat * input.ticketIds.length;
  const total = fareTotal + feeTotal;
  if (![fareTotal, feeTotal, total].every(Number.isSafeInteger)) throw new Error('BUS_TOTAL_OUT_OF_RANGE');

  const claimRef = db.collection('ledger_idempotency').doc(`bus-booking-payment:${input.bookingId}`);
  const passengerRef = db.collection('wallets').doc(input.passengerUid);
  const agencyRef = db.collection('wallets').doc(input.agencyUid);
  const treasuryRef = db.collection('platform_treasury').doc('XAF');
  const ledgerRef = db.collection('wallet_ledger').doc(`bus_${input.bookingId}`);
  const ticketRefs = input.ticketIds.map(id => db.collection('bus').doc(id));
  const tripRef = db.collection('trips').doc(input.tripId);
  const at = Timestamp.now();

  return db.runTransaction(async tx => {
    const claimSnap = await tx.get(claimRef);
    if (claimSnap.exists) {
      const claim = claimSnap.data()!;
      if (claim.uid !== input.passengerUid || claim.tripId !== input.tripId || claim.totalMinor !== total) {
        throw new Error('BUS_IDEMPOTENCY_CONFLICT');
      }
      return { transactionId: String(claim.txId), totalPaidMinor: total, ticketFareMinor: fareTotal, platformFeeMinor: feeTotal, duplicate: true };
    }
    const [passengerSnap, agencySnap, treasurySnap, tripSnap, ...ticketSnaps] = await Promise.all([
      tx.get(passengerRef), tx.get(agencyRef), tx.get(treasuryRef), tx.get(tripRef), ...ticketRefs.map(ref => tx.get(ref)),
    ]);
    if (!passengerSnap.exists) throw new Error('PASSENGER_WALLET_NOT_FOUND');
    if (!agencySnap.exists) throw new Error('AGENCY_WALLET_NOT_PROVISIONED');
    if (!treasurySnap.exists) throw new Error('PLATFORM_TREASURY_NOT_PROVISIONED');
    if (!tripSnap.exists) throw new Error('BUS_TRIP_NOT_FOUND');
    const passenger = passengerSnap.data()!;
    const agency = agencySnap.data()!;
    const treasury = treasurySnap.data()!;
    if (passenger.status !== 'active' || agency.status !== 'active') throw new Error('WALLET_NOT_ACTIVE');
    if (String(passenger.currency || 'XAF') !== 'XAF' || String(agency.currency || 'XAF') !== 'XAF' || String(treasury.currency || 'XAF') !== 'XAF') throw new Error('BUS_CURRENCY_MISMATCH');
    const trip = tripSnap.data()!;
    const bookedSeats: string[] = Array.isArray(trip.bookedSeats) ? trip.bookedSeats : [];
    const pendingSeats: string[] = Array.isArray(trip.pendingSeats) ? trip.pendingSeats : [];
    if (input.seatNumbers.some(seat => bookedSeats.includes(seat) || !pendingSeats.includes(seat))) throw new Error('BUS_SEAT_HOLD_CONFLICT');
    if (ticketSnaps.some(s => !s.exists || s.data()?.userId !== input.passengerUid || s.data()?.paymentStatus !== 'pending' || s.data()?.bookingStatus !== 'pending')) throw new Error('BUS_TICKET_STATE_CONFLICT');
    const passengerBalance = Number(passenger.balanceMinor ?? 0);
    const passengerAvailable = Number(passenger.availableBalanceMinor ?? passengerBalance);
    const agencyBalance = Number(agency.balanceMinor ?? 0);
    const agencyAvailable = Number(agency.availableBalanceMinor ?? agencyBalance);
    const treasuryBalance = Number(treasury.balanceMinor ?? 0);
    if (!Number.isSafeInteger(passengerAvailable) || passengerAvailable < total) throw new Error('INSUFFICIENT_FUNDS');
    if (![agencyBalance, agencyAvailable, treasuryBalance].every(Number.isSafeInteger)) throw new Error('INVALID_LEDGER_BALANCE');

    const txId = `bus_${input.bookingId}`;
    tx.update(passengerRef, { balanceMinor: passengerBalance - total, availableBalanceMinor: passengerAvailable - total, updatedAt: at, lastTransactionAt: at });
    tx.update(agencyRef, { balanceMinor: agencyBalance + fareTotal, availableBalanceMinor: agencyAvailable + fareTotal, totalEarnedMinor: FieldValue.increment(fareTotal), updatedAt: at, lastTransactionAt: at });
    tx.update(treasuryRef, { balanceMinor: treasuryBalance + feeTotal, updatedAt: at });
    const entry = {
      id: txId, uid: input.passengerUid, type: 'bus_booking', status: 'completed', currency: 'XAF',
      amountMinor: total, feeMinor: feeTotal, netAmountMinor: fareTotal, reference: input.bookingId,
      description: 'Bus ticket booking', tripId: input.tripId, agencyUid: input.agencyUid,
      ticketIds: input.ticketIds, seatNumbers: input.seatNumbers, createdAt: at, completedAt: at, updatedAt: at,
    };
    tx.set(ledgerRef, entry);
    tx.set(db.collection('users').doc(input.passengerUid).collection('transactions').doc(txId), entry);
    tx.set(db.collection('users').doc(input.agencyUid).collection('transactions').doc(txId), {
      ...entry, uid: input.agencyUid, type: 'bus_booking_earning', amountMinor: fareTotal, feeMinor: 0, netAmountMinor: fareTotal,
    });
    tx.set(claimRef, { idempotencyKey: claimRef.id, uid: input.passengerUid, type: 'bus_booking', txId, status: 'completed', totalMinor: total, tripId: input.tripId, ticketIds: input.ticketIds, createdAt: at });
    tx.update(tripRef, {
      pendingSeats: FieldValue.arrayRemove(...input.seatNumbers),
      bookedSeats: FieldValue.arrayUnion(...input.seatNumbers),
      occupancy: FieldValue.increment(input.seatNumbers.length),
      updatedAt: at,
    });
    ticketRefs.forEach((ref, index) => tx.update(ref, {
      paymentStatus: 'paid', bookingStatus: 'confirmed', status: 'booked',
      ticketFareMinor: input.farePerSeatMinor, platformFeeMinor: feePerSeat,
      totalPaidMinor: input.farePerSeatMinor + feePerSeat,
      amount: input.farePerSeatMinor / 100, bookingFee: feePerSeat / 100,
      totalCharge: (input.farePerSeatMinor + feePerSeat) / 100,
      ledgerTransactionId: txId, paidAt: at, updatedAt: at,
    }));
    return { transactionId: txId, totalPaidMinor: total, ticketFareMinor: fareTotal, platformFeeMinor: feeTotal, duplicate: false };
  });
}
