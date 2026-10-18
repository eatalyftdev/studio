/**
 * POST /api/orders/transition { collection, id, to }
 *
 * Party-guarded status transitions for the live order workflow
 * (placed → confirmed → assigned → picked_up → in_transit → delivered,
 * plus cancelled). The caller must be a party to the mission
 * (userId / driverId / agentId matches the session uid).
 * Each transition fans out via the unified notify service.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { emitOrderEvent, type OrderCollection } from '@/lib/notify/order-workflow';
import type { NotifyEvent } from '@/lib/notify/types';
import { handleCors, withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTIONS = ['rides', 'food_orders', 'parcels'] as const;

const TRANSITIONS: Record<string, NotifyEvent> = {
  confirmed: 'order.confirmed',
  assigned: 'order.assigned',
  picked_up: 'order.picked_up',
  in_transit: 'order.in_transit',
  delivered: 'order.delivered',
  cancelled: 'order.cancelled',
};

const BodySchema = z.object({
  collection: z.enum(COLLECTIONS),
  id: z.string().min(1).max(128),
  to: z.enum(Object.keys(TRANSITIONS) as [string, ...string[]]),
});

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const { collection, id, to } = parsed.data;
  const ref = db.collection(collection).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const doc = snap.data() as Record<string, unknown>;

  const party = [doc.userId, doc.driverId, doc.agentId].includes(decoded.uid);
  if (!party) return NextResponse.json({ error: 'FORBIDDEN', message: 'Not a party to this mission.' }, { status: 403 });
  if (doc.status === 'delivered' || doc.status === 'completed' || doc.status === 'cancelled') {
    return NextResponse.json({ error: 'TERMINAL_STATE', message: 'Mission already closed.' }, { status: 409 });
  }

  await ref.update({ status: to, updatedAt: FieldValue.serverTimestamp() });
  runInBackground(async () => {
    await emitOrderEvent({ collection: collection as OrderCollection, docId: id, event: TRANSITIONS[to] });
  }, 'orders/transition:notify');
  return NextResponse.json({ ok: true, status: to });
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
