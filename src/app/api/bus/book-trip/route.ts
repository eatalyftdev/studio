import { NextRequest, NextResponse } from 'next/server';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';
import { postBusTicketBookingSettlement } from '@/lib/payments/mariadb-ledger';
import { verifyToken, corsHeaders, handleCors } from '@/lib/api-auth';
import { triggerBusTicketBooked } from '@/lib/mail/triggers';

import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyBusBookingConfirmed } from '@/lib/whatsapp/triggers/bus';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { runInBackground } from '@/lib/background';
import { maskEmail } from '@/lib/log-redact';
import { verifySafePinHash, SAFE_PIN_LOCKOUT_MS } from '@/lib/security/safe-pin';

// Named `eatalyft` database — shares the shared singleton so every writer
// targets the same DB and there is only one app instance.
function getAdminDb() {
  const db = getAdminFirestore();
  if (!db) throw new Error('[Admin SDK] Firebase Firestore unavailable');
  return db;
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
    bookingFee?: number;
    pin: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400, headers: cors });
  }

  const { tripId, seatNumbers, passengerName, passengerPhone, paymentMethod } = body;

  if (!tripId || !Array.isArray(seatNumbers) || seatNumbers.length < 1 || seatNumbers.length > 5 || !passengerName || !passengerPhone) {
    return NextResponse.json({ error: 'Provide tripId, 1–5 seats, passenger name and phone.' }, { status: 400, headers: cors });
  }
  if (new Set(seatNumbers).size !== seatNumbers.length || seatNumbers.some((seat) => typeof seat !== 'string' || !/^[A-Z0-9-]{1,8}$/i.test(seat))) {
    return NextResponse.json({ error: 'Invalid or duplicate seat selection.' }, { status: 400, headers: cors });
  }
  if (paymentMethod !== 'wallet' && paymentMethod !== 'momopay') {
    return NextResponse.json({ error: 'Unsupported payment method.' }, { status: 400, headers: cors });
  }
  if (paymentMethod === 'momopay') {
    return NextResponse.json({
      error: 'MOBILE_MONEY_CHECKOUT_NOT_CONFIGURED',
      message: 'Mobile Money bus checkout is not yet connected to a confirmed provider payment flow. No seat has been booked.',
    }, { status: 501, headers: cors });
  }
  if (!/^\\d{4,6}$/.test(String(body.pin || ''))) {
    return NextResponse.json({ error: 'A valid Safe PIN is required.' }, { status: 400, headers: cors });
  }

  const db = getAdminDb();
  const pinRef = db.doc(`users/${bookingUserId}/security/credentials`);
  const pinNow = Date.now();
  const pinCheck = await db.runTransaction(async (tx) => {
    const snap = await tx.get(pinRef);
    if (!snap.exists) return { valid: false as const, status: 403, error: 'PIN_NOT_CONFIGURED' };
    const data = snap.data() || {};
    const lockoutUntil = Number(data.lockoutUntil || 0);
    if (lockoutUntil > pinNow) {
      return { valid: false as const, status: 429, error: 'PIN_LOCKED', retryAfterSeconds: Math.ceil((lockoutUntil - pinNow) / 1000) };
    }
    const valid = verifySafePinHash(String(body.pin), String(data.pinSalt || ''), String(data.pinHash || ''));
    if (!valid) {
      const attempts = Number(data.failedAttempts || 0) + 1;
      const lockedUntil = attempts >= 3 ? pinNow + SAFE_PIN_LOCKOUT_MS : 0;
      tx.set(pinRef, { failedAttempts: attempts >= 3 ? 0 : attempts, lockoutUntil: lockedUntil, updatedAt: new Date().toISOString() }, { merge: true });
      return { valid: false as const, status: 401, error: 'INVALID_PIN', ...(lockedUntil ? { retryAfterSeconds: SAFE_PIN_LOCKOUT_MS / 1000 } : {}) };
    }
    tx.set(pinRef, { failedAttempts: 0, lockoutUntil: 0, lastVerifiedAt: new Date().toISOString() }, { merge: true });
    return { valid: true as const };
  });
  if (!pinCheck.valid) return NextResponse.json(pinCheck, { status: pinCheck.status, headers: cors });

  // Resolve the authenticated profile and assigned role from MariaDB.
  const bookingUserRows = await dbQuery<(RowDataPacket & {role_slug:string;full_name:string;email:string|null})[]>(
    `SELECT r.slug AS role_slug,u.full_name,u.email FROM users u
     INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
     INNER JOIN roles r ON r.id=ur.role_id
     WHERE u.uid=? AND u.status='active' ORDER BY ur.is_primary DESC LIMIT 1`,
    [bookingUserId],
  );
  if (!bookingUserRows[0]) return NextResponse.json({error:'USER_PROFILE_NOT_FOUND'},{status:403,headers:cors});
  const bookingUserRole: string = bookingUserRows[0].role_slug;
  const subAgentName: string = bookingUserRows[0].full_name || bookingUserRows[0].email || '';

  try {
    const result = await db.runTransaction(async (tx) => {
      /* ============================================================
         PHASE 1 — ALL READS (must come before any writes)
      ============================================================ */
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

      const tripPrice: number = Number(trip.price ?? 0);
      if (!Number.isFinite(tripPrice) || tripPrice <= 0) throw new Error('Invalid trip fare');
      const agencyId: string = trip.agencyId ?? '';
      if (!agencyId) throw new Error('Trip has no assigned agency');
      const isSubAgent = bookingUserRole === 'sub_agent' && bookingUserId !== agencyId;

      let agencyName = trip.agencyName ?? '';
      if (agencyId && !agencyName) {
        const agencySnap = await tx.get(db.collection('agencies').doc(agencyId));
        if (agencySnap.exists) {
          const a = agencySnap.data()!;
          agencyName = a.businessName || a.name || a.displayName || '';
        }
      }

      // Fixed settlement: agency receives 100% of base fare; platform receives 200 XAF per seat.
      const pricePerSeat = tripPrice;
      const bookingFeePerSeat = 200;
      const fareFare = pricePerSeat * seatNumbers.length;
      const bookingFeeTotal = bookingFeePerSeat * seatNumbers.length;
      const totalCharge = fareFare + bookingFeeTotal;
      const commission = 0;
      const agencyShareTotal = fareFare;

      /* ============================================================
         PHASE 2 — ALL WRITES (after all reads above)
      ============================================================ */

      // Financial settlement is performed atomically in MariaDB after seat reservation.

      // Create ticket docs (one per seat) in 'bus' collection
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
          agencyName,                              // ← ticket attribution snapshot
          userId: bookingUserId,
          bookedBy: bookingUserId,
          bookedByRole: bookingUserRole,
          subAgentId: isSubAgent ? bookingUserId : null,
          subAgentName: isSubAgent ? subAgentName : null,
          customerName: passengerName,
          customerPhone: passengerPhone,
          from: trip.origin ?? '',
          to: trip.destination ?? '',
          seatNumber: seat,
          price: pricePerSeat,
          basePrice: pricePerSeat,
          bookingFee: bookingFeePerSeat,
          fee: bookingFeePerSeat,
          totalCharge: pricePerSeat + bookingFeePerSeat,
          ticketFareMinor: Math.round(pricePerSeat * 100),
          platformFeeMinor: 20000,
          totalPaidMinor: Math.round((pricePerSeat + bookingFeePerSeat) * 100),
          platformEarning: bookingFeePerSeat,
          agencyEarning: pricePerSeat,
          subAgentEarning: 0,
          breakdownVersion: 'fixed-200-xaf-per-ticket-v1',
          appliedPeak: false,
          // ──────────────────────────────────────────────
          departureDate: departureAt,
          departureAt,
          busNumber: trip.busNumber ?? '',
          busClass: trip.busClass ?? 'classic',
          stationId: trip.stationId ?? '',
          stationName: trip.stationName ?? '',
          stationLocation: trip.stationLocation ?? '',
          status: 'booked',
          paymentStatus: 'pending',
          paymentMethod,
          checkedIn: false,
          ticketCode,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }

      // Mark seats as booked on the trip
      tx.update(tripRef, {
        bookedSeats: FieldValue.arrayUnion(...seatNumbers),
        pendingSeats: FieldValue.arrayRemove(...seatNumbers),
        occupancy: FieldValue.increment(seatNumbers.length),
        updatedAt: Timestamp.now(),
      });

      // Audit log
      const auditRef = db.collection('audits').doc();
      tx.set(auditRef, {
        action: 'bus_ticket_booked',
        actor: bookingUserId,
        actorRole: bookingUserRole,
        subAgentId: isSubAgent ? bookingUserId : null,
        subAgentName: isSubAgent ? subAgentName : null,
        tripId,
        agencyId,
        agencyName,
        seatNumbers,
        passengerName,
        farePaid: fareFare,
        bookingFee: bookingFeeTotal,
        totalCharge,
        platformEarning: bookingFeeTotal,
        agencyEarning: agencyShareTotal,
        subAgentEarning: 0,
        breakdownVersion: 'fixed-200-xaf-per-ticket-v1',
        paymentMethod,
        ticketIds,
        ticketCodes,
        timestamp: Timestamp.now(),
      });

      return {
        ticketIds,
        ticketCodes,
        bookingId: ticketIds[0],
        agencyId,
        totalFare: fareFare,
        bookingFee: bookingFeeTotal,
        totalCharge,
        pricePerSeat,
        bookingFeePerSeat,
        stationId: trip.stationId ?? '',
        stationName: trip.stationName ?? '',
        stationLocation: trip.stationLocation ?? '',
      };
    });

    if (paymentMethod === 'wallet') {
      let settlement;
      try {
        settlement = await postBusTicketBookingSettlement({
          bookingId: result.bookingId,
          passengerUid: bookingUserId,
          agencyUid: result.agencyId,
          tripId,
          tickets: result.ticketIds.map((ticketId, index) => ({
            ticketId,
            ticketFareMinor: Math.round(result.pricePerSeat * 100),
            seatNumber: seatNumbers[index],
          })),
          idempotencyKey: `bus-booking-payment:${result.bookingId}`,
        });
        if (settlement.totalPaidMinor !== Math.round(result.totalCharge * 100)) {
          throw new Error('BUS_SETTLEMENT_TOTAL_MISMATCH');
        }
        result.totalFare = settlement.ticketFareMinor / 100;
        result.bookingFee = settlement.platformFeeMinor / 100;
        result.totalCharge = settlement.totalPaidMinor / 100;
        (result as any).ledgerTransactionId = settlement.transactionId;
        (result as any).ticketSettlements = settlement.tickets;
        try {
          await Promise.all(result.ticketIds.map((ticketId:string,index:number)=>db.collection('bus').doc(ticketId).set({
            paymentStatus:'paid',bookingStatus:'confirmed',status:'booked',
            ticketFareMinor:Math.round(result.pricePerSeat*100),platformFeeMinor:20000,
            totalPaidMinor:Math.round((result.pricePerSeat+200)*100),
            amount:result.pricePerSeat,bookingFee:200,totalCharge:result.pricePerSeat+200,
            ledgerTransactionId:settlement.transactionId,updatedAt:Timestamp.now(),
          },{merge:true})));
        } catch (projectionError) {
          // MariaDB outbox retries this projection; financial settlement remains committed.
          console.warn('[Bus/Book] Ticket status projection deferred to outbox',projectionError);
        }
      } catch (settlementError) {
        const reason = settlementError instanceof Error ? settlementError.message : 'BUS_SETTLEMENT_FAILED';
        try {
          await db.runTransaction(async tx => {
            const tripRef = db.collection('trips').doc(tripId);
            const currentTrip = await tx.get(tripRef);
            if (currentTrip.exists) {
              tx.update(tripRef, {
                bookedSeats: FieldValue.arrayRemove(...seatNumbers),
                pendingSeats: FieldValue.arrayUnion(...seatNumbers),
                occupancy: FieldValue.increment(-seatNumbers.length),
                updatedAt: Timestamp.now(),
              });
            }
          });
          await Promise.all(result.ticketIds.map((ticketId:string)=>db.collection('bus').doc(ticketId).delete()));
        } catch (compensationError) {
          console.error('[Bus/Book] Reservation compensation failed', compensationError);
        }
        return NextResponse.json({error:reason},{status:402,headers:cors});
      }
    }

    // All post-response work (ticket email, WhatsApp, push) runs AFTER the
    // response via the platform-scheduled `after()` hook — no detached
    // promises that freeze mid-flight and resume on an unrelated request.
    runInBackground(async () => {
      const userSnap = await db.collection('users').doc(bookingUserId).get();
      const u = userSnap.data() || {};
      const tripSnap2 = await db.collection('trips').doc(tripId).get();
      const trip = tripSnap2.data() || {};
      const agencySnap = trip.agencyId ? await db.collection('agencies').doc(trip.agencyId).get() : null;
      const agency = agencySnap?.data() || {};
      const departureAt: any = trip.departureAt;
      const depDate = departureAt?.toDate ? departureAt.toDate() : new Date();
      const locale: 'en' | 'fr' =
        (u.language || u.locale || u.preferredLanguage) === 'fr' ? 'fr' : 'en';

      // ── ONE emailed confirmation per ticket (single sender, EN/FR, idempotent) ──
      if (u.email) {
        const emailResult = await triggerBusTicketBooked({
          recipientEmail: u.email,
          status: paymentMethod === 'wallet' ? 'paid' : 'confirmed',
          userName: passengerName,
          bookingId: result.bookingId,
          referenceCode: result.ticketCodes?.[0] || result.bookingId,
          busCompany: agency.businessName || agency.name || trip.agencyName || 'Bus Operator',
          pickupLocation: `${trip.origin || ''} · ${result.stationName || ''}`.replace(/^ · | · $/g, '') || 'Origin',
          dropoffLocation: trip.destination || 'Destination',
          departureDateTime: depDate.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }),
          seatNumber: seatNumbers,
          totalAmount: result.totalCharge,
          paymentMethod: paymentMethod === 'wallet' ? 'EataPay (Wallet)' : 'Mobile Money',
          downloadUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/profile/history?ticket=${result.bookingId}`,
          locale,
        });
        if (!emailResult.success) {
          console.warn(`[Bus/Book] Ticket email failed for ${maskEmail(u.email)}:`, emailResult.error);
        }
      } else {
        console.warn('[Bus/Book] No email on file — ticket confirmation email skipped');
      }

      // ── WhatsApp booking confirmation (Meta Cloud API template) ──
      await notifyBusBookingConfirmed({
        id: result.ticketCodes?.[0] ?? result.bookingId,
        passenger: { name: passengerName, phone: passengerPhone },
        busRoute: `${trip.origin || ''} → ${trip.destination || ''}`,
        departureTime: depDate.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
        boardingPoint: `${trip.origin || ''} · ${result.stationName || ''}`.replace(/^ · | · $/g, '') || trip.origin || '',
        dropoffPoint: trip.destination || '',
        seatNumbers: seatNumbers.join(', '),
        totalFare: `XAF ${result.totalCharge.toLocaleString()}`,
        operatorName: agency.businessName || agency.name || trip.agencyName || 'Bus Operator',
      });

      // ── Push + WhatsApp to the passenger. NO email channel: the single
      //    confirmation above is the only ticket email. ──
      const notifyUserRecord = await fetchUserForNotification(bookingUserId);
      if (notifyUserRecord) {
        await notifyUser(notifyUserRecord, ['whatsapp', 'fcm'], NotificationEvent.BUS_TICKET_BOOKED, {
          route:     `${trip.origin || ''} → ${trip.destination || ''}`,
          departure: depDate.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }),
          seat:      seatNumbers.join(', '),
          ref:       result.ticketCodes?.[0] ?? result.bookingId,
        });
      }
    }, 'bus/book-trip:confirmations');

    return NextResponse.json({ success: true, ...result }, { status: 200, headers: cors });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Booking failed';
    return NextResponse.json({ error: message }, { status: 400, headers: cors });
  }
}
