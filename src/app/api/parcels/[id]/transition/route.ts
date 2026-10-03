export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { transitionParcel } from '@/lib/parcels/service';
import { ParcelTransitionError } from '@/lib/parcels/machine';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  to: z.enum([
    'payment_confirmed', 'awaiting_assignment', 'assigned', 'picked_up',
    'in_transit', 'delivered', 'settled', 'cancelled', 'failed', 'returned',
  ]),
  otp: z.string().trim().length(6).optional(),
  photoUrl: z.string().url().max(1000).optional(),
  note: z.string().max(500).optional(),
  agentId: z.string().trim().max(128).optional(),
});

/**
 * POST /api/parcels/[id]/transition — drive the parcel status machine.
 *
 * Auth: Firebase token. RBAC: the assigned agent (owns the mission), the
 * sender (cancel only), or admin/dispatch. Zod-validated, 20/min/IP.
 * Delivery requires the 6-digit OTP (hash-compared, never stored plaintext);
 * a photo URL may be attached as handover proof. Every move writes the
 * timeline + audit; delivery credits agent earnings (85/15, ledger input).
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/parcels/transition', 20, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;
  const { id } = await context.params;

  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  try {
    const { getDb, getAuth } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
    const snap = await db.collection('parcels').doc(id).get();
    if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const p = snap.data() as Record<string, unknown>;

    const rec = await getAuth().getUser(callerUid).catch(() => null);
    const role = String((rec?.customClaims as { role?: unknown } | undefined)?.role || '');
    const privileged = ['admin', 'super_admin', 'superadmin', 'dispatch', 'dispatcher'].includes(role);
    const isAgent = String(p.agentId || p.delivery_agent_id || '') === callerUid && callerUid !== '';
    const isSender = String(p.userId || '') === callerUid;

    if (body.to === 'cancelled' && !(isSender || isAgent || privileged)) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (body.to !== 'cancelled' && !(isAgent || privileged)) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Assigned agent or dispatch only.' }, { status: 403 });
    }

    const out = await transitionParcel({
      parcelId: id,
      to: body.to,
      actorUid: callerUid,
      actorRole: role || (isAgent ? 'agent' : isSender ? 'sender' : 'unknown'),
      ip,
      otp: body.otp,
      photoUrl: body.photoUrl,
      note: body.note,
    });
    return NextResponse.json(out);
  } catch (err) {
    if (err instanceof ParcelTransitionError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: 422 });
    }
    const status = (err as { status?: number }).status ?? 500;
    const message = err instanceof Error ? err.message : 'Transition failed.';
    logger.error('parcel transition failed', { userId: callerUid, extra: { id, err: message } });
    return NextResponse.json({ error: status === 500 ? 'INTERNAL_ERROR' : message, message }, { status });
  }
}
