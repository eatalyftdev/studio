export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/station/book-seat
 *
 * Creates a bus booking on behalf of a walk-in passenger and updates
 * the trip's bookedSeats / pendingSeats arrays atomically.
 *
 * Runs via Admin SDK — bypasses client Firestore security rules.
 * Allowed roles: sub_agent, agency_manager, admin.
 *
 * Body: { tripId, agencyId, stationId, seatNumber, name, phone, paid, agentId }
 */
export async function POST(req: NextRequest) {
    // ── 1. Auth ────────────────────────────────────────────────────────────────
    const tokenResult = await verifyToken(req);
    if ('error' in tokenResult) return tokenResult.error;
    const uid = tokenResult.decoded.uid;

    const db = getDb();

    // ── 2. Load caller's role from Firestore ───────────────────────────────────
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

    // ── 3. Parse body ──────────────────────────────────────────────────────────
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

    // ── 4. Load trip and verify seat availability ──────────────────────────────
    const tripRef = db.collection('trips').doc(tripId);
    const tripSnap = await tripRef.get();

    if (!tripSnap.exists) {
        return NextResponse.json({ error: 'NOT_FOUND', message: 'Trip not found.' }, { status: 404 });
    }

    const trip = tripSnap.data()!;

    // Ensure the caller belongs to this agency (admins skip this check)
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

    // ── 5. Create the booking document ────────────────────────────────────────
    const bookingId   = `AGT-${Date.now().toString(36).toUpperCase()}`;
    const paymentStatus = paid ? 'paid'      : 'pending';
    const bookingStatus = paid ? 'confirmed' : 'pending';

    const bookingRef = db.collection('bus').doc();
    await bookingRef.set({
        bookingId,
        tripId,
        agencyId,
        stationId:    stationId || userData.stationId || '',
        seatNumber,
        customerName: name.trim(),
        phone:        phone.trim(),
        paymentStatus,
        status:       bookingStatus,
        bookedByAgent: true,
        agentId:      uid,
        from:         trip.origin      || '',
        to:           trip.destination || '',
        amount:       trip.price       || 0,
        userId:       '',
        createdAt:    FieldValue.serverTimestamp(),
    });

    // ── 6. Update trip seat arrays ────────────────────────────────────────────
    const seatField = paid ? 'bookedSeats' : 'pendingSeats';
    await tripRef.update({
        [seatField]:  FieldValue.arrayUnion(seatNumber),
        updatedAt:    FieldValue.serverTimestamp(),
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
