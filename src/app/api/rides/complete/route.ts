import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';
import { fetchDriverRequestsInTx, syncDriverRequestsWrite } from '@/lib/sync-driver-request';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];

  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();

  const upstream = await proxyToService(
    `${RIDE_API_URL}/api/rides/complete`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      console.log('[Rides/Complete] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  console.log('[Rides/Complete] Railway unavailable — using Firebase fallback');
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) return NextResponse.json({ error: 'SYSTEM_OFFLINE' }, { status: 503 });

  try {
    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;
    const { rideId, distanceMeters, durationMinutes } = body;

    const result = await db.runTransaction(async (tx) => {
      const rideRef = db.collection('rides').doc(rideId);

      // ── All reads first (Firestore read-before-write rule) ──────────────
      const rideSnap = await tx.get(rideRef);
      if (!rideSnap.exists) throw new Error('Manifest node not found.');
      const ride = rideSnap.data()!;

      if (ride.driverId !== driverId) throw new Error('Authorization Violation.');

      const customerWalletRef = db.collection('wallets').doc(ride.userId);
      const promoRef = ride.promoId ? db.collection('promo_codes').doc(ride.promoId) : null;

      const [customerWalletSnap, promoSnap, driverRequestsSnap] = await Promise.all([
        tx.get(customerWalletRef),
        promoRef ? tx.get(promoRef) : Promise.resolve(null),
        fetchDriverRequestsInTx(db, tx, rideId),
      ]);

      // ── Business logic ────────────────────────────────────────────────
      const totalFare = calculateRideFare({ distanceMeters: distanceMeters || 0, durationMinutes: durationMinutes || 0 });
      const discountAmount = Number(ride.discount || 0);

      if (ride.paymentStatus !== 'paid' && ride.paymentMethod === 'wallet') {
        const balance = (customerWalletSnap as any).data()?.balance || 0;
        if (balance < totalFare) return { success: false, error: 'PAYMENT_REQUIRED', outstanding: totalFare };
        tx.update(customerWalletRef, { balance: FieldValue.increment(-totalFare), updatedAt: FieldValue.serverTimestamp() });
        tx.update(db.collection('users').doc(ride.userId), { 'wallet.balance': FieldValue.increment(-totalFare) });
      }

      // ── All writes ────────────────────────────────────────────────────
      const pilotEarnings = Math.round(totalFare * 0.75);
      tx.set(db.collection('wallets').doc(driverId), { balance: FieldValue.increment(pilotEarnings), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.update(db.collection('drivers').doc(driverId), {
        availability: 'available',
        currentJobId: null,
        totalTrips: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const promo = (promoSnap as any)?.data?.();
      if (promo?.creatorId && promo.creatorId !== 'none' && discountAmount > 0) {
        const influencerId = promo.creatorId;
        const adminCommission = Math.round(discountAmount * 0.35);
        const influencerYield = discountAmount - adminCommission;
        tx.update(db.collection('influencers').doc(influencerId), {
          revenue: FieldValue.increment(influencerYield),
          balance: FieldValue.increment(influencerYield),
          promoCodesUsed: FieldValue.increment(1),
          lastActivity: FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('wallets').doc(influencerId), { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }

      tx.update(rideRef, {
        status: 'completed',
        fare: totalFare,
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        paymentStatus: 'paid',
      });

      syncDriverRequestsWrite(tx, driverRequestsSnap, 'completed', driverId);

      return { success: true, fare: totalFare };
    });

    if ((result as { error?: string }).error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
