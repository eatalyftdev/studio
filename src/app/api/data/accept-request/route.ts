/**
 * POST /api/data/accept-request
 * body: { requestId: string, orderType: 'parcel' | 'food' }
 *
 * Atomically assigns a delivery mission to the authenticated agent:
 *  1. Verifies the parcel/food_order is still unassigned.
 *  2. Verifies the agent is available (not already on a job).
 *  3. Updates the parcel/food_order (status, agentId, assignedAt).
 *  4. Updates the agent profile (availability: 'busy', currentJobId).
 *
 * Auth: __eatalyft_session cookie  (role must be agent / delivery_agent).
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }
  const role = session.role ?? '';
  if (role !== 'agent' && role !== 'delivery_agent') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: { requestId?: string; orderType?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { requestId, orderType } = body;
  if (!requestId || !orderType) {
    return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
  }

  const col = orderType === 'food' ? 'food_orders' : 'parcels';
  const newStatus = orderType === 'food' ? 'out_for_delivery' : 'assigned';

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  try {
    const { FieldValue } = await import('firebase-admin/firestore');

    await db.runTransaction(async (tx) => {
      const jobRef    = db.collection(col).doc(requestId);
      const agentRef  = db.collection('agents').doc(session.uid);

      const [jobSnap, agentSnap] = await Promise.all([tx.get(jobRef), tx.get(agentRef)]);

      if (!jobSnap.exists) throw new Error('Mission node expired.');
      if (jobSnap.data()?.agentId) throw new Error('Mission already claimed.');
      if (agentSnap.data()?.availability !== 'available') {
        throw new Error('Terminal busy. Complete your current mission first.');
      }

      tx.update(jobRef, {
        status:     newStatus,
        agentId:    session.uid,
        assignedAt: FieldValue.serverTimestamp(),
        updatedAt:  FieldValue.serverTimestamp(),
      });

      tx.update(agentRef, {
        availability: 'busy',
        currentJobId: requestId,
        lastSeen:     FieldValue.serverTimestamp(),
        updatedAt:    FieldValue.serverTimestamp(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[api/data/accept-request] error:', err?.message);
    const status = err.message.includes('expired') || err.message.includes('claimed') || err.message.includes('busy')
      ? 409
      : 500;
    return NextResponse.json({ error: err.message }, { status });
  }
}
