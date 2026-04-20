import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { verifyToken, corsHeaders, handleCors } from '@/lib/api-auth';

function getAdminDb() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY!)) });
  }
  return getFirestore();
}

function generateTicketCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export async function OPTIONS(request: NextRequest) {
  return handleCors(request) ?? new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get('origin')) });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  const cors = corsHeaders(origin);

  const preflightResponse = handleCors(request);
  if (preflightResponse) return preflightResponse;

  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const { decoded } = authResult;
  const bookingUserId = decoded.uid;

  let body: {
    tripId: string;
    seatNumbers: string[];
    passengerName: string;
    passengerPhone: string;
    paymentMethod: 'wallet' | 'momopay';
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400, headers: cors });
  }

  const { tripId, seatNumbers, passengerName, passengerPhone, paymentMethod } = body;

  if (!tripId || !seatNumbers?.length || !passengerName || !passengerPhone) {
    return NextResponse.json({ error: 'Missing required fields: tripId, seatNumbers, passengerName, passengerPhone' }, { status: 400, headers: cors });
  }

  const db = getAdminDb();

  try {
    const result = await db.runTransaction(async (tx) => {
      const tripRef = db.collection('trips').doc(tripId);
      const tripSnap = await tx.get(tripRef);
      if (!tripSnap.exists) throw new Error('Trip not found');

      const trip = tripSnap.data()!;
      if (trip.status === 'cancelled' || trip.status === 'completed') {
        throw new Error(`Trip is ${trip.status} and cannot accept bookings`);
      }

      const bookedSeats: string[] = trip.bookedSeats ?? [];
      const pendingSeats: string[] = trip.pendingSeats ?? [];
      const unavailable = seatNumbers.filter(s => bookedSeats.includes(s) || pendingSeats.includes(s));
      if (unavailable.length > 0) {
        throw new Error(`Seat(s) no longer available: ${unavailable.join(', ')}`);
      }

      const pricePerSeat: number = trip.price ?? 0;
      const totalFare = pricePerSeat * seatNumbers.length;
      const agencyId: string = trip.agencyId ?? '';

      // ── Wallet debit (customer) ──────────────────────────────────────
      if (paymentMethod === 'wallet') {
        const customerWalletRef = db.collection('wallets').doc(bookingUserId);
        const customerWalletSnap = await tx.get(customerWalletRef);
        if (!customerWalletSnap.exists) throw new Error('Wallet not found. Please top up your wallet first.');
        const balance: number = customerWalletSnap.data()?.balance ?? 0;
        if (balance < totalFare) {
          throw new Error(`Insufficient balance. Need ${totalFare.toLocaleString()} XAF, have ${balance.toLocaleString()} XAF.`);
        }
        tx.update(customerWalletRef, {
          balance: FieldValue.increment(-totalFare),
          updatedAt: Timestamp.now(),
        });

        // ── Wallet credit (agency manager) ─────────────────────────────
        if (agencyId) {
          const agencyWalletRef = db.collection('wallets').doc(agencyId);
          const agencyWalletSnap = await tx.get(agencyWalletRef);
          if (agencyWalletSnap.exists) {
            tx.update(agencyWalletRef, {
              balance: FieldValue.increment(totalFare),
              updatedAt: Timestamp.now(),
            });
          } else {
            tx.set(agencyWalletRef, {
              balance: totalFare,
              currency: 'XAF',
              createdAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
            });
          }
        }

        // ── Sub-agent commission (5%) ───────────────────────────────────
        const bookerRole: string = decoded.firebase?.sign_in_provider ?? '';
        const userRole: string = (decoded as any).role ?? '';
        if (userRole === 'sub_agent' && bookingUserId !== agencyId) {
          const commission = Math.floor(totalFare * 0.05);
          if (commission > 0) {
            const subAgentWalletRef = db.collection('wallets').doc(bookingUserId);
            const subAgentWalletSnap = await tx.get(subAgentWalletRef);
            if (subAgentWalletSnap.exists) {
              tx.update(subAgentWalletRef, {
                balance: FieldValue.increment(commission),
                updatedAt: Timestamp.now(),
              });
            } else {
              tx.set(subAgentWalletRef, {
                balance: commission,
                currency: 'XAF',
                createdAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
              });
            }
          }
        }

        // ── Transaction record (debit) ─────────────────────────────────
        const txRef = db.collection('transactions').doc();
        tx.set(txRef, {
          userId: bookingUserId,
          type: 'bus_ticket_payment',
          amount: -totalFare,
          currency: 'XAF',
          description: `Bus ticket: ${trip.origin} → ${trip.destination} (${seatNumbers.join(', ')})`,
          tripId,
          agencyId,
          paymentMethod: 'wallet',
          status: 'completed',
          createdAt: Timestamp.now(),
        });
      }

      // ── Create bus ticket docs (one per seat) ──────────────────────────
      const ticketIds: string[] = [];
      const ticketCodes: string[] = [];
      const departureAt: Timestamp = trip.departureAt ?? Timestamp.now();

      for (const seat of seatNumbers) {
        const ticketRef = db.collection('bus').doc();
        const ticketCode = generateTicketCode();
        ticketIds.push(ticketRef.id);
        ticketCodes.push(ticketCode);

        tx.set(ticketRef, {
          tripId,
          agencyId,
          userId: bookingUserId,
          bookedBy: bookingUserId,
          bookedByRole: (decoded as any).role ?? 'customer',
          customerName: passengerName,
          customerPhone: passengerPhone,
          from: trip.origin ?? '',
          to: trip.destination ?? '',
          seatNumber: seat,
          price: pricePerSeat,
          totalFare: pricePerSeat,
          departureDate: departureAt,
          departureAt,
          busNumber: trip.busNumber ?? '',
          busClass: trip.busClass ?? 'classic',
          status: 'booked',
          paymentStatus: paymentMethod === 'wallet' ? 'paid' : 'pending',
          paymentMethod,
          checkedIn: false,
          ticketCode,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }

      // ── Update trip: mark seats as booked ─────────────────────────────
      tx.update(tripRef, {
        bookedSeats: FieldValue.arrayUnion(...seatNumbers),
        occupancy: FieldValue.increment(seatNumbers.length),
        updatedAt: Timestamp.now(),
      });

      // ── Audit entry ───────────────────────────────────────────────────
      const auditRef = db.collection('audits').doc();
      tx.set(auditRef, {
        action: 'bus_ticket_booked',
        actor: bookingUserId,
        actorRole: (decoded as any).role ?? 'customer',
        tripId,
        agencyId,
        seatNumbers,
        passengerName,
        totalFare,
        paymentMethod,
        ticketIds,
        ticketCodes,
        timestamp: Timestamp.now(),
      });

      return { ticketIds, ticketCodes, totalFare, pricePerSeat, agencyId };
    });

    return NextResponse.json({
      success: true,
      ticketIds: result.ticketIds,
      ticketCodes: result.ticketCodes,
      totalFare: result.totalFare,
      pricePerSeat: result.pricePerSeat,
    }, { status: 200, headers: cors });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Booking failed';
    return NextResponse.json({ error: message }, { status: 400, headers: cors });
  }
}
