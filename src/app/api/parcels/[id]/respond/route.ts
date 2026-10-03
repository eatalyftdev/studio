export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { respondOffer } from '@/lib/parcels/assignment';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  accept: z.boolean(),
});

/**
 * POST /api/parcels/[id]/respond — the OFFERED agent accepts or declines.
 * Only the offered agent may call it. Accept → `assigned` + delivery OTP
 * issued. Decline → instant re-offer to the next-nearest agent.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/parcels/respond', 30, 60_000);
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
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
    const snap = await db.collection('parcels').doc(id).get();
    if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const offer = (snap.data() as Record<string, unknown>).currentOffer as { agentUid?: string } | undefined;
    if (!offer?.agentUid || offer.agentUid !== callerUid) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'No active offer for this agent.' }, { status: 403 });
    }
    const out = await respondOffer(id, callerUid, body.accept, 'agent');
    return NextResponse.json(out);
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500;
    const message = err instanceof Error ? err.message : 'Respond failed.';
    logger.error('parcel respond failed', { userId: callerUid, extra: { id, err: message } });
    return NextResponse.json({ error: status === 500 ? 'INTERNAL_ERROR' : message, message }, { status });
  }
}
