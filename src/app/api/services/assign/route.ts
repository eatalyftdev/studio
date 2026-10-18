
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const AssignSchema = z.object({
  serviceId: z.string().trim().min(1).max(128),
  type: z.enum(['ride', 'food', 'parcel']),
});

const DISPATCH_ROLES = new Set(['admin', 'super_admin', 'superadmin', 'dispatch', 'dispatcher']);

/**
 * @fileOverview Mission Dispatch Authority.
 * Ranks and assigns the nearest available partner to a manifest.
 *
 * Auth: Firebase token + dispatch role (admin/dispatch). Never anonymous:
 * an open dispatch endpoint lets anyone drain partner availability.
 * Rate limited: 30/min/IP. Inputs validated with zod.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/services/assign', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;

  // Dispatch role required (custom claims, users-doc fallback).
  try {
    const rec = await getAuth().getUser(callerUid);
    const claimRole = String((rec.customClaims as { role?: unknown } | undefined)?.role || '');
    let role = claimRole;
    if (!DISPATCH_ROLES.has(role)) {
      const db0 = getDb();
      const uSnap = await db0.collection('users').doc(callerUid).get();
      role = String(uSnap.exists ? ((uSnap.data() as Record<string, unknown>).role || '') : '');
    }
    if (!DISPATCH_ROLES.has(role)) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Dispatch role required.' }, { status: 403 });
    }
  } catch (err) {
    logger.warn('assign: role check failed', { extra: { err: (err as Error).message } });
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }

  let body: z.infer<typeof AssignSchema>;
  try {
    body = AssignSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Missing dispatch parameters.' }, { status: 400 });
  }
  const { serviceId, type } = body;
  try {
    const db = getDb();
    const collectionMap: Record<string, string> = {
        ride: 'rides',
        food: 'food_orders',
        parcel: 'parcels'
    };

    const serviceRef = db.collection(collectionMap[type]).doc(serviceId);
    const serviceSnap = await serviceRef.get();

    if (!serviceSnap.exists) {
        return NextResponse.json({ error: "Manifest node not found." }, { status: 404 });
    }

    const serviceData = serviceSnap.data()!;
    const pickupCoords = serviceData.pickupCoords || serviceData.location; // Handle different naming schemas

    if (!pickupCoords) {
        return NextResponse.json({ error: "Geospatial telemetry missing from manifest." }, { status: 400 });
    }

    // 1. Identify Target Workforce
    const workerCollection = type === 'ride' ? 'drivers' : 'agents';
    const workersSnap = await db.collection(workerCollection)
        .where('isOnline', '==', true)
        .where('availability', '==', 'available')
        .get();

    if (workersSnap.empty) {
        return NextResponse.json({ error: "NO_PARTNERS_ONLINE", message: "Scanning grid... no available units found." }, { status: 404 });
    }

    // 2. Proximity Ranking
    const rankedWorkers = workersSnap.docs
        .map(doc => {
            const data = doc.data();
            const dist = haversineDistance(
                { latitude: pickupCoords.latitude || pickupCoords.lat, longitude: pickupCoords.longitude || pickupCoords.lng },
                { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
            );
            return { id: doc.id, data, dist };
        })
        .sort((a, b) => a.dist - b.dist);

    const targetWorker = rankedWorkers[0];

    // 3. Atomic Assignment Handshake
    const result = await db.runTransaction(async (tx) => {
        const workerRef = db.collection(workerCollection).doc(targetWorker.id);
        const sSnap = await tx.get(serviceRef);
        const wSnap = await tx.get(workerRef);

        if (sSnap.data()?.status === 'assigned' || sSnap.data()?.status === 'matched') {
            throw new Error("Mission already claimed during handshake.");
        }

        const workerIdField = type === 'ride' ? 'driverId' : 'agentId';
        const nextStatus = type === 'ride' ? 'matched' : (type === 'parcel' ? 'assigned' : 'out_for_delivery');

        tx.update(serviceRef, {
            [workerIdField]: targetWorker.id,
            status: nextStatus,
            assignedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(workerRef, {
            availability: 'busy',
            currentJobId: serviceId,
            updatedAt: FieldValue.serverTimestamp()
        });

        return { success: true, partnerId: targetWorker.id };
    });

    // Unified notify: customer + assigned partner. Fire-and-forget.
    runInBackground(async () => {
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({
        collection: collectionMap[type] as 'rides' | 'food_orders' | 'parcels',
        docId: serviceId,
        event: 'order.assigned',
      });
    }, 'services/assign:notify');

    return NextResponse.json(result);

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
