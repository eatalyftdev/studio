export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { offerParcel } from '@/lib/parcels/assignment';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  /** Manual dispatch: omitting agentUid auto-suggests the nearest agent. */
  agentUid: z.string().trim().min(1).max(128).optional(),
});

/**
 * POST /api/parcels/[id]/assign — manual (admin/dispatch) or auto-suggest
 * assignment. Creates a 5-minute offer; the parcel moves to `assigned` only
 * when the agent accepts (see /respond). Zod-validated, 30/min/IP.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/parcels/assign', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;
  const { id } = await context.params;

  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await request.json().catch(() => ({})));
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  try {
    const { getAuth } = await import('@/ai/firebase');
    const rec = await getAuth().getUser(callerUid).catch(() => null);
    const role = String((rec?.customClaims as { role?: unknown } | undefined)?.role || '');
    if (!['admin', 'super_admin', 'superadmin', 'dispatch', 'dispatcher'].includes(role)) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin or dispatch only.' }, { status: 403 });
    }
    const out = await offerParcel({ parcelId: id, agentUid: body.agentUid, actorUid: callerUid, actorRole: role });
    return NextResponse.json(out);
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500;
    const message = err instanceof Error ? err.message : 'Assign failed.';
    logger.error('parcel assign failed', { userId: callerUid, extra: { id, err: message } });
    return NextResponse.json({ error: status === 500 ? 'INTERNAL_ERROR' : message, message }, { status });
  }
}
