export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * PATCH /api/station/update-ticket
 *
 * Edits a bus booking (ticket). Writes an audit log entry on every change.
 * Validates no seat conflicts on seat number change.
 *
 * Body: {
 *   ticketId: string          – Firestore doc ID in `bus` collection
 *   tripId?: string           – required if changing seatNumber (for conflict check)
 *   seatNumber?: string
 *   customerName?: string
 *   phone?: string
 *   paymentStatus?: 'paid'|'pending'|'unpaid'
 *   bookingStatus?: 'reserved'|'confirmed'|'cancelled'
 *   deleted?: boolean         – soft-delete
 * }
 *
 * Allowed roles: sub_agent (own tickets only), agency_manager, admin, super_admin
 */

type AuditAction = 'EDIT' | 'STATUS_CHANGE';

interface ChangeEntry {
    field: string;
    from: any;
    to: any;
}

export async function PATCH(req: NextRequest) {
    const tokenResult = await verifyToken(req);
    if ('error' in tokenResult) return tokenResult.error;
    const uid = tokenResult.decoded.uid;

    const db = getDb();

    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) {
        return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    const userData = userSnap.data()!;
    const role: string = userData.role || '';

    const ALLOWED_ROLES = ['sub_agent', 'agency_manager', 'admin', 'super_admin'];
    if (!ALLOWED_ROLES.includes(role)) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'BAD_REQUEST', message: 'Invalid JSON body.' }, { status: 400 });
    }

    const { ticketId, tripId, seatNumber, customerName, phone, paymentStatus, bookingStatus, deleted } = body;

    // Ticket records are permanent financial/operational evidence. Never soft-delete them.
    if (deleted !== undefined) {
        return NextResponse.json({
            error: 'TICKET_DELETION_DISABLED',
            message: 'Tickets cannot be deleted. Change the booking status to cancelled; the full audit history will remain available.',
        }, { status: 409 });
    }

    if (!ticketId) {
        return NextResponse.json({ error: 'BAD_REQUEST', message: 'ticketId is required.' }, { status: 400 });
    }

    const ticketRef = db.collection('bus').doc(ticketId);
    const ticketSnap = await ticketRef.get();
    if (!ticketSnap.exists) {
        return NextResponse.json({ error: 'NOT_FOUND', message: 'Ticket not found.' }, { status: 404 });
    }

    const ticket = ticketSnap.data()!;

    // sub_agents can only edit their own tickets
    if (role === 'sub_agent' && ticket.agentId !== uid) {
        return NextResponse.json({ error: 'FORBIDDEN', message: 'You can only edit your own bookings.' }, { status: 403 });
    }

    // sub_agents cannot edit tickets for completed/cancelled trips (manager override needed)
    if (role === 'sub_agent' && (ticket.bookingStatus === 'confirmed' || ticket.bookingStatus === 'cancelled')) {
        // allow payment status and passenger detail edits, but not seat changes
        if (seatNumber && seatNumber !== ticket.seatNumber) {
            return NextResponse.json({
                error: 'FORBIDDEN',
                message: 'Seat changes are locked for confirmed tickets. Contact your manager.'
            }, { status: 403 });
        }
    }

    // Validate seat conflict if changing seat number
    if (seatNumber && seatNumber !== ticket.seatNumber) {
        const resolvedTripId = tripId || ticket.tripId;
        if (!resolvedTripId) {
            return NextResponse.json({ error: 'BAD_REQUEST', message: 'tripId required for seat change.' }, { status: 400 });
        }
        const tripSnap = await db.collection('trips').doc(resolvedTripId).get();
        if (!tripSnap.exists) {
            return NextResponse.json({ error: 'NOT_FOUND', message: 'Trip not found.' }, { status: 404 });
        }
        const tripData = tripSnap.data()!;
        const bookedSeats: string[] = tripData.bookedSeats ?? [];
        const pendingSeats: string[] = tripData.pendingSeats ?? [];
        const oldSeat = ticket.seatNumber;
        // Exclude the current ticket's own seat from conflict check
        const conflictBooked = bookedSeats.filter((s: string) => s !== oldSeat).includes(seatNumber);
        const conflictPending = pendingSeats.filter((s: string) => s !== oldSeat).includes(seatNumber);
        if (conflictBooked || conflictPending) {
            return NextResponse.json({
                error: 'SEAT_TAKEN',
                message: `Seat ${seatNumber} is already reserved by another passenger.`
            }, { status: 409 });
        }
    }

    // Build update payload
    const updates: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
    const changes: ChangeEntry[] = [];
    let actionType: AuditAction = 'EDIT';

    {
        if (seatNumber !== undefined && seatNumber !== ticket.seatNumber) {
            changes.push({ field: 'seatNumber', from: ticket.seatNumber, to: seatNumber });
            updates.seatNumber = seatNumber;

            // Update trip seat arrays atomically
            const resolvedTripId = tripId || ticket.tripId;
            if (resolvedTripId) {
                const tripRef = db.collection('trips').doc(resolvedTripId);
                const oldSeatField = ticket.paymentStatus === 'paid' ? 'bookedSeats' : 'pendingSeats';
                const newSeatField = (paymentStatus ?? ticket.paymentStatus) === 'paid' ? 'bookedSeats' : 'pendingSeats';
                await tripRef.update({
                    [oldSeatField]: FieldValue.arrayRemove(ticket.seatNumber),
                    [newSeatField]: FieldValue.arrayUnion(seatNumber),
                    updatedAt: FieldValue.serverTimestamp(),
                });
            }
        }

        if (customerName !== undefined && customerName !== ticket.customerName) {
            changes.push({ field: 'customerName', from: ticket.customerName, to: customerName });
            updates.customerName = customerName;
        }

        if (phone !== undefined && phone !== ticket.phone) {
            changes.push({ field: 'phone', from: ticket.phone, to: phone });
            updates.phone = phone;
        }

        if (paymentStatus !== undefined && paymentStatus !== ticket.paymentStatus) {
            actionType = 'STATUS_CHANGE';
            changes.push({ field: 'paymentStatus', from: ticket.paymentStatus, to: paymentStatus });
            updates.paymentStatus = paymentStatus;

            // Keep trip seat arrays in sync with payment status
            const resolvedTripId = tripId || ticket.tripId;
            if (resolvedTripId) {
                const tripRef = db.collection('trips').doc(resolvedTripId);
                const currentSeat = seatNumber ?? ticket.seatNumber;
                if (paymentStatus === 'paid' && ticket.paymentStatus !== 'paid') {
                    await tripRef.update({
                        pendingSeats: FieldValue.arrayRemove(currentSeat),
                        bookedSeats: FieldValue.arrayUnion(currentSeat),
                        updatedAt: FieldValue.serverTimestamp(),
                    });
                } else if (paymentStatus !== 'paid' && ticket.paymentStatus === 'paid') {
                    await tripRef.update({
                        bookedSeats: FieldValue.arrayRemove(currentSeat),
                        pendingSeats: FieldValue.arrayUnion(currentSeat),
                        updatedAt: FieldValue.serverTimestamp(),
                    });
                }
            }
        }

        if (bookingStatus !== undefined && bookingStatus !== ticket.bookingStatus) {
            actionType = 'STATUS_CHANGE';
            changes.push({ field: 'bookingStatus', from: ticket.bookingStatus, to: bookingStatus });
            updates.bookingStatus = bookingStatus;

            if (bookingStatus === 'cancelled') {
                // Release the seat from the trip
                const resolvedTripId = tripId || ticket.tripId;
                if (resolvedTripId) {
                    const tripRef = db.collection('trips').doc(resolvedTripId);
                    const currentSeat = seatNumber ?? ticket.seatNumber;
                    await tripRef.update({
                        bookedSeats: FieldValue.arrayRemove(currentSeat),
                        pendingSeats: FieldValue.arrayRemove(currentSeat),
                        updatedAt: FieldValue.serverTimestamp(),
                    });
                }
            }
        }
    }

    if (changes.length === 0) {
        return NextResponse.json({ success: true, message: 'No changes detected.' });
    }

    await ticketRef.update(updates);

    // Write immutable audit log
    await db.collection('ticketAuditLogs').add({
        ticketId,
        tripId: ticket.tripId || '',
        agencyId: ticket.agencyId || '',
        stationId: ticket.stationId || '',
        actionType,
        performedBy: uid,
        performedByRole: role,
        changes,
        timestamp: FieldValue.serverTimestamp(),
        bookingId: ticket.bookingId || '',
        customerName: ticket.customerName || '',
    });

    return NextResponse.json({ success: true, ticketId, changes });
}

export async function DELETE() {
    return NextResponse.json({
        error: 'TICKET_DELETION_DISABLED',
        message: 'Tickets are permanent operational and financial records and cannot be deleted.',
    }, { status: 405 });
}
