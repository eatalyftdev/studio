import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Types for booking data
export interface EventBooking {
  id?: string;
  eventId: string;
  userId: string;
  tier: 'early_bird' | 'standard' | 'vip' | 'vvip';
  qrCode?: string;
  status: 'confirmed' | 'used' | 'cancelled' | 'refunded';
  bookedAt?: any;
  usedAt?: any;
  refundedAt?: any;
}

// In-memory/stub storage - in production this would be Firestore
const bookingsStorage: Map<string, EventBooking> = new Map();

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const db = getAdminFirestore();
    if (!db) {
      // Fallback to in-memory storage
      const allBookings = [...bookingsStorage.values()].map(b => ({
        id: b.id || '',
        ...b,
      }));
      return NextResponse.json({ bookings: allBookings });
    }

    // Get query parameters for pagination and filtering
    const url = new URL(request.url);
    const eventId = url.searchParams.get('eventId') || undefined;
    const status = url.searchParams.get('status') || undefined;
    const limit = parseInt(url.searchParams.get('limit') || '50', 10);
    const offset = parseInt(url.searchParams.get('offset') || '0', 10);

    const collectionRef = db.collection('bookings');
    // Fetch all bookings and apply filters client-side to avoid Firestore query type issues
    const allSnap = await collectionRef.get();
    let bookings = allSnap.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as EventBooking));

    // Apply filters
    if (eventId) {
      bookings = bookings.filter((b: EventBooking) => b.eventId === eventId);
    }
    if (status) {
      bookings = bookings.filter((b: EventBooking) => b.status === status);
    }

    // Apply client-side pagination
    const total = bookings.length;
    bookings = bookings.slice(offset, offset + limit);

    return NextResponse.json({ bookings, total });
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_BOOKINGS_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const body = await request.json();

    if (!body.eventId || !body.userId || !body.tier) {
      return NextResponse.json({ error: 'Missing required fields: eventId, userId, tier', code: 'INVALID_REQUEST' }, { status: 400 });
    }

    const booking: EventBooking = {
      id: crypto.randomUUID(),
      eventId: String(body.eventId),
      userId: String(body.userId),
      tier: body.tier as 'early_bird' | 'standard' | 'vip' | 'vvip',
      status: 'confirmed',
      bookedAt: new Date().toISOString(),
    };

    const db = getAdminFirestore();
    if (db) {
      await db.collection('bookings').doc(booking.id!).set(booking);

      // Deduct inventory from the associated event
      try {
        const eventRef = db.collection('events').doc(body.eventId!);
        const eventDoc = await eventRef.get();
        if (eventDoc.exists) {
          const eventData = eventDoc.data() as { remainingInventory: number; totalInventory: number };
          await eventRef.update({
            remainingInventory: Math.max(0, (eventData.remainingInventory || eventData.totalInventory) - 1),
          });
        }
      } catch (e) {
        console.warn('[admin/events/bookings] Failed to update event inventory:', e);
      }
    } else {
      bookingsStorage.set(booking.id!, booking);
    }

    // Audit log
    await writeAdminAuditLog({
      actorUid: auth.uid,
      actorEmail: auth.email ?? null,
      actorRole: auth.role ?? null,
      action: 'booking.create',
      targetType: 'booking',
      targetId: booking.id,
      details: { eventId: body.eventId, tier: body.tier, userId: body.userId },
    });

    return NextResponse.json({ booking });
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_BOOKING_CREATE_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');

export const PUT = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const body = await request.json();

    if (!body.bookingId || !body.status) {
      return NextResponse.json({ error: 'Missing required fields: bookingId, status', code: 'INVALID_REQUEST' }, { status: 400 });
    }

    // Validate status value
    if (!['confirmed', 'used', 'cancelled', 'refunded'].includes(body.status)) {
      return NextResponse.json({ error: 'Invalid status value', code: 'INVALID_STATUS' }, { status: 400 });
    }

    const db = getAdminFirestore();
    if (db) {
      const bookingRef = db.collection('bookings').doc(body.bookingId);

      // Check if booking exists
      const bookingDoc = await bookingRef.get();
      if (!bookingDoc.exists) {
        return NextResponse.json({ error: 'Booking not found', code: 'NOT_FOUND' }, { status: 404 });
      }

      const updates: any = { status: body.status };

      if (body.status === 'used') {
        updates.usedAt = new Date().toISOString();
      } else if (body.status === 'refunded') {
        updates.refundedAt = new Date().toISOString();
      }

      await bookingRef.update(updates);

      // Audit log
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorEmail: auth.email ?? null,
        actorRole: auth.role ?? null,
        action: `booking.${body.status}`,
        targetType: 'booking',
        targetId: body.bookingId,
        details: { status: body.status },
      });

      return NextResponse.json({ success: true });
    } else {
      // In-memory update
      const booking = bookingsStorage.get(body.bookingId);
      if (!booking) {
        return NextResponse.json({ error: 'Booking not found', code: 'NOT_FOUND' }, { status: 404 });
      }

      booking.status = body.status;

      if (body.status === 'used') {
        booking.usedAt = new Date().toISOString();
      } else if (body.status === 'refunded') {
        booking.refundedAt = new Date().toISOString();
      }

      return NextResponse.json({ success: true });
    }
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_BOOKING_UPDATE_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');

export const DELETE = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const body = await request.json();

    if (!body.bookingId) {
      return NextResponse.json({ error: 'Missing required field: bookingId', code: 'INVALID_REQUEST' }, { status: 400 });
    }

    const db = getAdminFirestore();
    if (db) {
      await db.collection('bookings').doc(body.bookingId).delete();

      // Audit log
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorEmail: auth.email ?? null,
        actorRole: auth.role ?? null,
        action: 'booking.delete',
        targetType: 'booking',
        targetId: body.bookingId,
        details: {},
      });

      return NextResponse.json({ success: true });
    } else {
      bookingsStorage.delete(body.bookingId);
      return NextResponse.json({ success: true });
    }
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_BOOKING_DELETE_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');