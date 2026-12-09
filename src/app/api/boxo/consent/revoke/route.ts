/**
 * POST /api/boxo/consent/revoke
 *
 * Revoke the authenticated EataLyft user's access consent for one registered
 * Boxo miniapp. The user's UID and Boxo client ID are server-derived.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { dbExecute } from '@/lib/db/mysql';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { boxoClient, BoxoError, loadBoxoConfig } from '@/lib/boxo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({ app_id: z.string().trim().min(1).max(190) });

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const limit = serverRateLimit(getClientIp(request), '/api/boxo/consent/revoke', 5, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.resetAt);

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error_code: 'INVALID_APP' }, { status: 400 });

  const config = loadBoxoConfig();
  if (!config) return NextResponse.json({ error_code: 'BOXO_NOT_CONFIGURED' }, { status: 503 });
  if (!Object.values(config.miniappAppIds).includes(parsed.data.app_id)) {
    return NextResponse.json({ error_code: 'INVALID_APP' }, { status: 400 });
  }

  try {
    await boxoClient().revokeConsent({
      appId: parsed.data.app_id,
      userReference: auth.decoded.uid,
    });
    await dbExecute(
      `UPDATE boxo_consents
          SET revoked_at=UTC_TIMESTAMP(3)
        WHERE uid=? AND app_id=? AND revoked_at IS NULL`,
      [auth.decoded.uid, parsed.data.app_id],
    );
    return NextResponse.json({ status: 'ok' }, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error) {
    if (error instanceof BoxoError) {
      return NextResponse.json({ error_code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error_code: 'BOXO_CONSENT_REVOKE_FAILED' }, { status: 502 });
  }
}
