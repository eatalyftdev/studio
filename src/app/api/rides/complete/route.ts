import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';
import { fetchDriverRequestsInTx, syncDriverRequestsWrite } from '@/lib/sync-driver-request';
import { verifyToken } from '@/lib/api-auth';
import { loadCommissionRates } from '@/lib/commission-loader';
import { calculateCommission } from '@/lib/commission-engine';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = process.env.ADMIN_UID || '';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const driverId = authResult.decoded.uid;

  const body = await request.json();
  const authHeader = request.headers.get('Authorization');

  const upstream = await proxyToService(
    `${RIDE_API_URL}/api/rides/complete`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });

  try {
    const { rideId, distanceMeters, durationMinutes } = body;

    const commissionRates = await loadCommissionRates();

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
      const rideCommission = calculateCommission('ride', totalFare, commissionRates.ride);
      const pilotEarnings  = rideCommission.partnerPayout;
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
        platformCommission: rideCommission.commissionAmount,
        pilotPayout: pilotEarnings,
        commissionRate: rideCommission.percentage,
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        paymentStatus: 'paid',
      });

      syncDriverRequestsWrite(tx, driverRequestsSnap, 'completed', driverId);

      return { success: true, fare: totalFare, _userId: ride.userId };
    });

    if ((result as { error?: string }).error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });

    const completedUserId = (result as { _userId?: string })._userId;
    if (completedUserId) {
      fetchUserForNotification(completedUserId).then(u => {
        if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.RIDE_COMPLETED, {
          tripId: body.rideId ?? '',
          amount: (result as { fare?: number }).fare ?? 0,
        }).catch(() => {});
      }).catch(() => {});
    }

    return NextResponse.json({ success: (result as any).success, fare: (result as any).fare });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
