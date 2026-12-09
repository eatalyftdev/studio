/**
 * POST /api/boxo/connect
 *
 * EataLyft user → Boxo platform Direct Connect.
 * The browser/mobile client sends only the approved Showroom app_id. Identity
 * and verified contact fields are loaded from MariaDB on the server; callers
 * cannot supply or impersonate another user's reference or profile.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { boxoClient, BoxoError, loadBoxoConfig } from '@/lib/boxo';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  app_id: z.string().trim().min(1).max(190),
});

type UserRow = RowDataPacket & {
  uid: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  email_verified_at: Date | string | null;
  phone_verified_at: Date | string | null;
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const limit = serverRateLimit(getClientIp(request), '/api/boxo/connect', 10, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error_code: 'INVALID_APP' }, { status: 400 });
  }

  const config = loadBoxoConfig();
  if (!config) {
    return NextResponse.json({ error_code: 'BOXO_NOT_CONFIGURED' }, { status: 503 });
  }

  // Do not invent or accept arbitrary miniapp IDs. The app must be registered
  // in the server-side Showroom registry for this environment.
  if (!Object.values(config.miniappAppIds).includes(parsed.data.app_id)) {
    return NextResponse.json({ error_code: 'INVALID_APP' }, { status: 400 });
  }

  try {
    const rows = await dbQuery<UserRow[]>(
      `SELECT uid,email,phone,full_name,email_verified_at,phone_verified_at
         FROM users
        WHERE uid=? AND status='active'
        LIMIT 1`,
      [auth.decoded.uid],
    );
    const user = rows[0];
    if (!user) {
      return NextResponse.json({ error_code: 'USER_NOT_FOUND' }, { status: 404 });
    }

    const emailCandidate = user.email_verified_at && user.email
      ? user.email.trim().toLowerCase()
      : undefined;
    const email = emailCandidate && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(emailCandidate)
      ? emailCandidate
      : undefined;
    const phoneCandidate = user.phone_verified_at && user.phone ? user.phone.trim() : undefined;
    const phone = phoneCandidate && /^\\+[1-9]\\d{7,14}$/.test(phoneCandidate)
      ? phoneCandidate
      : undefined;
    if (!email && !phone) {
      return NextResponse.json({ error_code: 'VERIFIED_CONTACT_REQUIRED' }, { status: 403 });
    }

    const names = user.full_name.trim().split(/\s+/).filter(Boolean);
    const userData = {
      reference: user.uid,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      ...(names[0] ? { first_name: names[0] } : {}),
      ...(names.length > 1 ? { last_name: names.slice(1).join(' ') } : {}),
    };

    const tokens = await boxoClient().connect({
      client_id: config.clientId,
      app_id: parsed.data.app_id,
      user_data: userData,
    });

    if (!tokens?.token || !tokens?.refresh_token) {
      logger.error('[boxo] Direct Connect returned an incomplete token pair', {
        extra: { appId: parsed.data.app_id, uid: user.uid },
      });
      return NextResponse.json({ error_code: 'BOXO_CONNECT_FAILED' }, { status: 502 });
    }

    // The SDK invokes this gateway only after the user accepts the consent
    // screen. Keep a MariaDB audit record; Boxo remains the consent authority.
    await dbExecute(
      `INSERT INTO boxo_consents
       (uid,app_id,client_id,consent_version,consented_at,revoked_at,source)
       VALUES (?,?,?,'direct-v1',UTC_TIMESTAMP(3),NULL,'boxo_sdk')
       ON DUPLICATE KEY UPDATE
         client_id=VALUES(client_id),
         consent_version=VALUES(consent_version),
         consented_at=UTC_TIMESTAMP(3),
         revoked_at=NULL,
         source='boxo_sdk'`,
      [user.uid, parsed.data.app_id, config.clientId],
    );

    return NextResponse.json(
      { token: tokens.token, refresh_token: tokens.refresh_token },
      { headers: { 'Cache-Control': 'no-store, private', Pragma: 'no-cache' } },
    );
  } catch (error) {
    if (error instanceof BoxoError) {
      return NextResponse.json({ error_code: error.code }, { status: error.status });
    }
    logger.error('[boxo] Direct Connect failed', {
      extra: {
        appId: parsed.data.app_id,
        uid: auth.decoded.uid,
        error: error instanceof Error ? error.message : 'unknown',
      },
    });
    return NextResponse.json({ error_code: 'BOXO_CONNECT_FAILED' }, { status: 502 });
  }
}
