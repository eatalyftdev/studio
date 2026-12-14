import { NextRequest, NextResponse } from 'next/server';
import { withAuth, getClientIp } from '@/lib/api-auth';
import { withMysqlTransaction } from '@/lib/db/mysql';
import { revokeAllSessions } from '@/lib/auth/session-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Fintech compliance soft-delete:
 * Marks the account `deleted` (inactive) and revokes active sessions,
 * while preserving user identity, bookings, wallet ledger, and audit trail
 * for AML / fraud defense.
 */
export const POST = withAuth(async (request: NextRequest, decoded) => {
  let body: { reason?: string } = {};
  try {
    body = await request.json();
  } catch {}

  const reason = typeof body.reason === 'string' && body.reason.trim()
    ? body.reason.trim().slice(0, 240)
    : 'User requested account deactivation';
  const ip = getClientIp(request);

  await withMysqlTransaction(async (conn) => {
    await conn.execute(
      `UPDATE users SET status = 'deleted', updated_at = UTC_TIMESTAMP(3) WHERE uid = ?`,
      [decoded.uid],
    );
    await conn.execute(
      `INSERT INTO audit_logs (actor_uid, action, entity_type, entity_id, metadata, ip_address)
       VALUES (?, 'account.soft_deleted', 'user', ?, ?, ?)`,
      [decoded.uid, decoded.uid, JSON.stringify({ reason, retainedLedger: true }), ip],
    );
  });

  await revokeAllSessions(decoded.uid);

  return NextResponse.json({
    ok: true,
    status: 'deleted',
    message: 'Your account has been deactivated. Financial and booking records are retained per compliance policy.',
  });
});