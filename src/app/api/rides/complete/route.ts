import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  if (!db || !auth) return NextResponse.json({ error: 'SYSTEM_OFFLINE' }, { status: 503 });

  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;
    const { rideId, distanceMeters, durationMinutes } = await request.json();

    const result = await db.runTransaction(async (tx) => {
        // --- 1. ATOMIC READS ---
        const rideRef = db.collection('rides').doc(rideId);
        const rideSnap = await tx.get(rideRef);
        if (!rideSnap.exists) throw new Error("Manifest node not found.");
        const ride = rideSnap.data()!;

        const customerWalletRef = db.collection('wallets').doc(ride.userId);
        const promoRef = ride.promoId ? db.collection('promo_codes').doc(ride.promoId) : null;
        
        const [customerWalletSnap, promoSnap] = await Promise.all([
            tx.get(customerWalletRef),
            promoRef ? tx.get(promoRef) : Promise.resolve(null)
        ]);

        if (ride.driverId !== driverId) throw new Error("Authorization Violation.");

        const totalFare = calculateRideFare({ distanceMeters: distanceMeters || 0, durationMinutes: durationMinutes || 0 });
        const discountAmount = Number(ride.discount || 0);
        
        // --- 2. ATOMIC WRITES ---

        if (ride.paymentStatus !== 'paid' && ride.paymentMethod === 'wallet') {
            const balance = customerWalletSnap.data()?.balance || 0;
            if (balance < totalFare) return { success: false, error: 'PAYMENT_REQUIRED', outstanding: totalFare };
            tx.update(customerWalletRef, { balance: FieldValue.increment(-totalFare), updatedAt: FieldValue.serverTimestamp() });
            tx.update(db.collection('users').doc(ride.userId), { 'wallet.balance': FieldValue.increment(-totalFare) });
        }

        const pilotEarnings = Math.round(totalFare * 0.8);
        tx.set(db.collection('wallets').doc(driverId), { balance: FieldValue.increment(pilotEarnings), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.update(db.collection('drivers').doc(driverId), { availability: 'available', currentJobId: null, totalTrips: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });

        const promo = promoSnap?.data();
        if (promo?.creatorId && promo.creatorId !== 'none' && discountAmount > 0) {
            const adminCommission = Math.round(discountAmount * 0.35);
            const influencerYield = discountAmount - adminCommission;
            tx.update(db.collection('influencers').doc(promo.creatorId), { revenue: FieldValue.increment(influencerYield), balance: FieldValue.increment(influencerYield), lastActivity: FieldValue.serverTimestamp() });
            tx.set(db.collection('wallets').doc(promo.creatorId), { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        }

        tx.update(rideRef, { status: 'completed', fare: totalFare, completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), paymentStatus: 'paid' });

        return { success: true, fare: totalFare };
    });

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
