import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { verifyToken, corsHeaders, handleCors } from '@/lib/api-auth';
import { triggerBusTicketBooked } from '@/lib/mail/triggers';
import { calculateBusBreakdown, loadBusConfigAdmin } from '@/lib/bus/pricing';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyBusBookingConfirmed } from '@/lib/whatsapp/triggers/bus';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { runInBackground } from '@/lib/background';
import { maskEmail } from '@/lib/log-redact';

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
  const bookingGroupId = db.collection('bus_bookings').doc().id;

  // Load central pricing config OUTSIDE the transaction (read-only, OK to cache).
  const busConfig = await loadBusConfigAdmin(db);

  // Resolve booking user role + (if sub_agent) snapshot the user document so we
  // can persist a clean attribution record on every ticket.
  const bookingUserSnap = await db.collection('users').doc(bookingUserId).get();
  const bookingUserData = bookingUserSnap.exists ? bookingUserSnap.data()! : {};
  const bookingUserRole: string = bookingUserData.role ?? (decoded as any).role ?? 'customer';
  const subAgentName: string =
    bookingUserData.name || bookingUserData.displayName || bookingUserData.email || '';

  try {
    const bookingJournalId = db.collection('financial_ledger').doc().id;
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

      const tripPrice: number = trip.price ?? 0;
      const agencyId: string = trip.agencyId ?? '';
      if (!agencyId) throw new Error('AGENCY_NOT_CONFIGURED');
      const isSubAgent = bookingUserRole === 'sub_agent' && bookingUserId !== agencyId;

      // Snapshot agency name for ticket attribution
      let agencyName = trip.agencyName ?? '';
      if (agencyId && !agencyName) {
        const agencySnap = await tx.get(db.collection('agencies').doc(agencyId));
        if (agencySnap.exists) {
          const a = agencySnap.data()!;
          agencyName = a.businessName || a.name || a.displayName || '';
        }
      }

      /* ───────── Multi-Level Commission Engine ───────── */
      const breakdown = calculateBusBreakdown({
        basePrice: tripPrice,
        seatCount: seatNumbers.length,
        fromCity: trip.origin,
        toCity: trip.destination,
        isSubAgent,
        isPeak: !!trip.isPeak,
        config: busConfig,
      });

      const pricePerSeat = breakdown.perSeat.basePrice;
      const bookingFeePerSeat = breakdown.perSeat.fee;
      const bookingFeeTotal = breakdown.totals.fee;
      const fareFare = breakdown.totals.basePrice;
      const totalCharge = breakdown.totals.totalCharge;
      const commission = breakdown.totals.subAgentEarning;
      const agencyShareTotal = breakdown.totals.agencyEarning;

      // Read customer wallet
      let customerBalance = 0;
      let customerWalletExists = false;
      const customerWalletRef = db.collection('wallets').doc(bookingUserId);
      if (paymentMethod === 'wallet') {
        const customerWalletSnap = await tx.get(customerWalletRef);
        customerWalletExists = customerWalletSnap.exists;
        if (!customerWalletExists) throw new Error('Wallet not found. Please top up your wallet first.');
        customerBalance = customerWalletSnap.data()?.balance ?? 0;
        if (customerBalance < totalCharge) {
          throw new Error(`Insufficient balance. Need ₣${totalCharge.toLocaleString()}, have ₣${customerBalance.toLocaleString()}.`);
        }
      }

      // Read agency wallet
      let agencyWalletExists = false;
      let agencyWalletRef: FirebaseFirestore.DocumentReference | null = null;
      if (paymentMethod === 'wallet' && agencyId) {
        agencyWalletRef = db.collection('wallets').doc(agencyId);
        const agencyWalletSnap = await tx.get(agencyWalletRef);
        agencyWalletExists = agencyWalletSnap.exists;
      }

      // The fixed 200 XAF/seat fee must be credited to the configured platform wallet.
      let platformWalletExists = false;
      let platformWalletRef: FirebaseFirestore.DocumentReference | null = null;
      let platformUid: string | null = null;
      if (paymentMethod === 'wallet' && bookingFeeTotal > 0) {
        platformUid = process.env.ADMIN_UID || null;
        if (!platformUid || platformUid === bookingUserId || platformUid === agencyId) {
          throw new Error('PLATFORM_WALLET_NOT_CONFIGURED');
        }
        platformWalletRef = db.collection('wallets').doc(platformUid);
        const platformWalletSnap = await tx.get(platformWalletRef);
        platformWalletExists = platformWalletSnap.exists;
      }

      /* ============================================================
         PHASE 2 — ALL WRITES (after all reads above)
      ============================================================ */

      if (paymentMethod === 'wallet') {
        // Debit customer (fare + booking fee)
        tx.update(customerWalletRef, {
          balance: FieldValue.increment(-totalCharge),
          updatedAt: Timestamp.now(),
        });

        // Credit agency (its share of the fare — sub-agent commission, when applicable,
        // is deducted from this share by the central pricing engine)
        if (agencyWalletRef) {
          if (agencyWalletExists) {
            tx.update(agencyWalletRef, {
              balance: FieldValue.increment(agencyShareTotal),
              updatedAt: Timestamp.now(),
            });
          } else {
            tx.set(agencyWalletRef, {
              balance: agencyShareTotal,
              currency: 'XAF',
              createdAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
            });
          }
        }

        // Credit the platform wallet with the fixed 200 XAF/seat fee.
        if (platformWalletRef && platformUid) {
          if (platformWalletExists) {
            tx.update(platformWalletRef, {
              balance: FieldValue.increment(bookingFeeTotal),
              updatedAt: Timestamp.now(),
            });
          } else {
            tx.set(platformWalletRef, {
              balance: bookingFeeTotal,
              currency: 'XAF',
              createdAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
            });
          }
          tx.set(db.collection('users').doc(platformUid), {
            'wallet.balance': FieldValue.increment(bookingFeeTotal),
          }, { merge: true });
        }

        // Debit transaction record
        const txRef = db.collection('transactions').doc();
        tx.set(txRef, {
          userId: bookingUserId,
          type: 'bus_ticket_payment',
          amount: -totalCharge,
          farePaid: fareFare,
          bookingFeePaid: bookingFeeTotal,
          currency: 'XAF',
          description: `Bus ticket: ${trip.origin} → ${trip.destination} (${seatNumbers.join(', ')})`,
          tripId,
          agencyId,
          paymentMethod: 'wallet',
          status: 'completed',
          createdAt: Timestamp.now(),
        });
        const subTxRef = db.collection('users').doc(bookingUserId).collection('transactions').doc(txRef.id);
        tx.set(subTxRef, {
          userId: bookingUserId,
          type: 'bus_ticket_payment',
          amount: -totalCharge,
          farePaid: fareFare,
          bookingFeePaid: bookingFeeTotal,
          currency: 'XAF',
          details: `Bus ticket: ${trip.origin} → ${trip.destination}`,
          serviceType: 'Bus',
          transactionDate: Timestamp.now(),
          status: 'completed',
        });
        const agencyTxRef = db.collection('transactions').doc();
        const platformTxRef = db.collection('transactions').doc();
        if (agencyId) {
          tx.set(agencyTxRef, {
            userId: agencyId,
            type: 'bus_ticket_sale_credit',
            amount: fareFare,
            currency: 'XAF',
            tripId,
            bookingJournalId,
            description: `Agency fare credit: ${trip.origin} → ${trip.destination}`,
            status: 'completed',
            createdAt: Timestamp.now(),
          });
          tx.set(db.collection('users').doc(agencyId).collection('transactions').doc(agencyTxRef.id), {
            userId: agencyId,
            type: 'bus_ticket_sale_credit',
            amount: fareFare,
            currency: 'XAF',
            tripId,
            bookingJournalId,
            description: `Agency fare credit: ${trip.origin} → ${trip.destination}`,
            status: 'completed',
            transactionDate: Timestamp.now(),
          });
        }
        if (platformUid) {
          tx.set(platformTxRef, {
            userId: platformUid,
            type: 'bus_platform_fee_credit',
            amount: bookingFeeTotal,
            currency: 'XAF',
            tripId,
            bookingJournalId,
            description: `Bus platform fee: ${seatNumbers.length} seat(s)`,
            status: 'completed',
            createdAt: Timestamp.now(),
          });
          tx.set(db.collection('users').doc(platformUid).collection('transactions').doc(platformTxRef.id), {
            userId: platformUid,
            type: 'bus_platform_fee_credit',
            amount: bookingFeeTotal,
            currency: 'XAF',
            tripId,
            bookingJournalId,
            description: `Bus platform fee: ${seatNumbers.length} seat(s)`,
            status: 'completed',
            transactionDate: Timestamp.now(),
          });
        }

        // Balanced, immutable journal in whole XAF: purchaser debit = agency fare + platform fee.
        const journal = db.collection('financial_ledger');
        tx.create(journal.doc(`${bookingJournalId}-customer-debit`), {
          journalId: bookingJournalId,
          accountType: 'customer_wallet',
          accountId: bookingUserId,
          direction: 'debit',
          amountXaf: totalCharge,
          currency: 'XAF',
          reference: ticketCodes.join(','),
          service: 'bus_ticket',
          tripId,
          seatNumbers,
          createdAt: Timestamp.now(),
        });
        if (agencyId) {
          tx.create(journal.doc(`${bookingJournalId}-agency-credit`), {
            journalId: bookingJournalId,
            accountType: 'agency_wallet',
            accountId: agencyId,
            direction: 'credit',
            amountXaf: fareFare,
            currency: 'XAF',
            reference: ticketCodes.join(','),
            service: 'bus_ticket',
            tripId,
            seatNumbers,
            createdAt: Timestamp.now(),
          });
        }
        if (platformUid) {
          tx.create(journal.doc(`${bookingJournalId}-platform-credit`), {
            journalId: bookingJournalId,
            accountType: 'platform_wallet',
            accountId: platformUid,
            direction: 'credit',
            amountXaf: bookingFeeTotal,
            currency: 'XAF',
            reference: ticketCodes.join(','),
            service: 'bus_ticket',
            tripId,
            seatNumbers,
            createdAt: Timestamp.now(),
          });
        }
      }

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
          agencyName,                              // ticket attribution snapshot
          bookingGroupId,
          bookingId: bookingGroupId,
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
          // ── Per-ticket commission breakdown snapshot ──
          platformFeeSettled: paymentMethod === 'wallet',
          platformEarning: breakdown.perSeat.platformEarning,
          agencyEarning:   breakdown.perSeat.agencyEarning,
          subAgentEarning: breakdown.perSeat.subAgentEarning,
          breakdownVersion: breakdown.breakdownVersion,
          appliedPeak: breakdown.appliedPeak,
          // ──────────────────────────────────────────────
          departureDate: departureAt,
          departureAt,
          busNumber: trip.busNumber ?? '',
          busClass: trip.busClass ?? 'classic',
          stationId: trip.stationId ?? '',
          stationName: trip.stationName ?? '',
          stationLocation: trip.stationLocation ?? '',
          status: paymentMethod === 'wallet' ? 'booked' : 'pending_payment',
          paymentStatus: paymentMethod === 'wallet' ? 'paid' : 'pending',
          paymentMethod,
          checkedIn: false,
          ticketCode,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }

      // Wallet bookings are final immediately. Mobile-money bookings hold
      // seats as pending until a verified provider payment is settled server-side.
      if (paymentMethod === 'wallet') {
        tx.update(tripRef, {
          bookedSeats: FieldValue.arrayUnion(...seatNumbers),
          pendingSeats: FieldValue.arrayRemove(...seatNumbers),
          occupancy: FieldValue.increment(seatNumbers.length),
          updatedAt: Timestamp.now(),
        });
      } else {
        tx.update(tripRef, {
          pendingSeats: FieldValue.arrayUnion(...seatNumbers),
          updatedAt: Timestamp.now(),
        });
      }

      tx.set(db.collection('bus_bookings').doc(bookingGroupId), {
        bookingGroupId,
        bookingId: ticketIds[0],
        ticketIds,
        ticketCodes,
        tripId,
        agencyId,
        agencyName,
        userId: bookingUserId,
        seatNumbers,
        fareAmount: fareFare,
        bookingFeeAmount: bookingFeeTotal,
        totalCharge,
        paymentMethod,
        paymentStatus: paymentMethod === 'wallet' ? 'paid' : 'pending',
        status: paymentMethod === 'wallet' ? 'booked' : 'pending_payment',
        createdAt: Timestamp.now(),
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
        bookingGroupId,
        agencyId,
        agencyName,
        seatNumbers,
        passengerName,
        farePaid: fareFare,
        bookingFee: bookingFeeTotal,
        totalCharge,
        platformEarning: breakdown.totals.platformEarning,
        agencyEarning: breakdown.totals.agencyEarning,
        subAgentEarning: breakdown.totals.subAgentEarning,
        breakdownVersion: breakdown.breakdownVersion,
        paymentMethod,
        ticketIds,
        ticketCodes,
        timestamp: Timestamp.now(),
      });

      return {
        ticketIds,
        ticketCodes,
        bookingId: ticketIds[0],
        bookingGroupId,
        totalFare: fareFare,
        bookingFee: bookingFeeTotal,
        totalCharge,
        pricePerSeat,
        stationId: trip.stationId ?? '',
        stationName: trip.stationName ?? '',
        stationLocation: trip.stationLocation ?? '',
      };
    });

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
