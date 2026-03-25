import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { syncDriverRequestsOutside } from '@/lib/sync-driver-request';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
  }

  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;

    const { rideId } = await request.json();

    const rideRef = db.collection('rides').doc(rideId);
    const rideSnap = await rideRef.get();

    if (!rideSnap.exists) throw new Error('Mission node expired.');
    const ride = rideSnap.data()!;

    if (ride.driverId !== driverId) throw new Error('Unauthorized pilot: Manifest mismatch.');

    if (ride.status !== 'matched' && ride.status !== 'driver_arriving') {
      throw new Error('Invalid protocol state for commencement.');
    }

    await rideRef.update({
      status: 'in_progress',
      startedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    await syncDriverRequestsOutside(db, rideId, 'in_progress', driverId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
