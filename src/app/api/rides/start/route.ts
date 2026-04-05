import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { syncDriverRequestsOutside } from '@/lib/sync-driver-request';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const driverId = authResult.decoded.uid;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const { rideId } = await request.json();
    if (!rideId) return NextResponse.json({ error: 'MISSING_RIDE_ID', message: 'rideId is required.' }, { status: 400 });

    const rideRef = db.collection('rides').doc(rideId);
    const rideSnap = await rideRef.get();

    if (!rideSnap.exists) return NextResponse.json({ error: 'NOT_FOUND', message: 'Ride not found.' }, { status: 404 });
    const ride = rideSnap.data()!;

    if (ride.driverId !== driverId) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Not authorized for this ride.' }, { status: 403 });
    }

    if (ride.status !== 'matched' && ride.status !== 'driver_arriving') {
      return NextResponse.json({ error: 'INVALID_STATE', message: 'Ride is not in a startable state.' }, { status: 409 });
    }

    await rideRef.update({
      status: 'in_progress',
      startedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    await syncDriverRequestsOutside(db, rideId, 'in_progress', driverId);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
