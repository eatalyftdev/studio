export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import {
    verifyToken,
    getClientIp,
    serverRateLimit,
    rateLimitResponse,
} from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/station/book-seat
 *
 * Creates a bus booking on behalf of a walk-in passenger and updates
 * the trip's bookedSeats / pendingSeats arrays atomically.
 * Also writes an immutable CREATE audit log entry.
 *
 * Runs via Admin SDK — bypasses client Firestore security rules.
 * Allowed roles: sub_agent, agency_manager, admin, super_admin.
 *
 * Body: { tripId, agencyId, stationId, seatNumber, name, phone, paid, agentId }
 */
export async function POST(req: NextRequest) {
    const ip = getClientIp(req);
    const rl = serverRateLimit(ip, '/api/station/book-seat', 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.resetAt);

    const tokenResult = await verifyToken(req);
    if ('error' in tokenResult) return tokenResult.error;
    const uid = tokenResult.decoded.uid;

    const db = getDb();

    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) {
        return NextResponse.json({ error: 'UNAUTHORIZED', message: 'User profile not found.' }, { status: 401 });
    }
    const userData = userSnap.data()!;
    const role: string = userData.role || '';

    const ALLOWED_ROLES = ['sub_agent', 'agency_manager', 'admin', 'super_admin'];
    if (!ALLOWED_ROLES.includes(role)) {
        return NextResponse.json(
            { error: 'FORBIDDEN', message: 'Only station agents and agency managers may book seats.' },
            { status: 403 }
        );
    }

    let body: {
        tripId: string;
        agencyId: string;
        stationId?: string;
        seatNumber: string;
        name: string;
        phone: string;
        paid: boolean;
    };

    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'BAD_REQUEST', message: 'Invalid JSON body.' }, { status: 400 });
    }

    const { tripId, agencyId, stationId, seatNumber, name, phone, paid } = body;

    if (!tripId || !agencyId || !seatNumber || !name?.trim() || !phone?.trim()) {
        return NextResponse.json(
            { error: 'BAD_REQUEST', message: 'tripId, agencyId, seatNumber, name and phone are required.' },
            { status: 400 }
        );
    }

    const tripRef = db.collection('trips').doc(tripId);
    const tripSnap = await tripRef.get();

    if (!tripSnap.exists) {
        return NextResponse.json({ error: 'NOT_FOUND', message: 'Trip not found.' }, { status: 404 });
    }

    const trip = tripSnap.data()!;

    if (!['admin', 'super_admin'].includes(role)) {
        const callerAgencyId = userData.managedAgencyId || uid;
        if (trip.agencyId !== callerAgencyId && trip.agencyId !== agencyId) {
            return NextResponse.json(
                { error: 'FORBIDDEN', message: 'You are not authorised for this agency.' },
                { status: 403 }
            );
        }
    }

    const bookedSeats: string[]  = trip.bookedSeats  ?? [];
    const pendingSeats: string[] = trip.pendingSeats ?? [];

    if (bookedSeats.includes(seatNumber) || pendingSeats.includes(seatNumber)) {
        return NextResponse.json(
            { error: 'SEAT_TAKEN', message: `Seat ${seatNumber} is already reserved or booked.` },
            { status: 409 }
        );
    }

    // Resolve agency manager ID
    const agencyManagerId = (['admin', 'super_admin', 'agency_manager'].includes(role))
        ? uid
        : (userData.managedAgencyId || agencyId);

    const bookingId   = `AGT-${Date.now().toString(36).toUpperCase()}`;
    const paymentStatus = paid ? 'paid'      : 'pending';
    const bookingStatus = paid ? 'confirmed' : 'reserved';

    const resolvedStationId = stationId || userData.stationId || '';

    const bookingRef = db.collection('bus').doc();
    await bookingRef.set({
        bookingId,
        tripId,
        agencyId,
        stationId:      resolvedStationId,
        seatNumber,
        customerName:   name.trim(),
        phone:          phone.trim(),
        paymentStatus,
        bookingStatus,
        status:         bookingStatus,
        bookedByAgent:  true,
        agentId:        uid,
        agencyManagerId,
        from:           trip.origin      || '',
        to:             trip.destination || '',
        amount:         trip.price       || 0,
        userId:         '',
        deleted:        false,
        createdAt:      FieldValue.serverTimestamp(),
        updatedAt:      FieldValue.serverTimestamp(),
    });

    const seatField = paid ? 'bookedSeats' : 'pendingSeats';
    await tripRef.update({
        [seatField]:  FieldValue.arrayUnion(seatNumber),
        updatedAt:    FieldValue.serverTimestamp(),
    });

    // Write immutable CREATE audit log
    await db.collection('ticketAuditLogs').add({
        ticketId:       bookingRef.id,
        tripId,
        agencyId,
        stationId:      resolvedStationId,
        actionType:     'CREATE',
        performedBy:    uid,
        performedByRole: role,
        changes:        [],
        timestamp:      FieldValue.serverTimestamp(),
        bookingId,
        customerName:   name.trim(),
    });

    return NextResponse.json({
        success:      true,
        bookingDocId: bookingRef.id,
        bookingId,
        seatNumber,
        status:       bookingStatus,
        paymentStatus,
    });
}
