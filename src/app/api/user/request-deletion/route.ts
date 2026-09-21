/**
 * POST /api/user/request-deletion — user-initiated soft delete (mobile PWA).
 *
 * Sets users/{uid} { status:'deleted', deleted:true, deletedAt, deletionReason }
 * (matches the Deleted Accounts archive queries), disables the Firebase user
 * (login blocked at the provider) and revokes refresh tokens. Ledger, wallets
 * and history are PRESERVED (immutability). Bearer Firebase token required.
 * Distinct from POST /api/auth/delete-account (hard GDPR erasure).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  reason: z.string().max(500).optional(),
  confirm: z.literal(true, { errorMap: () => ({ message: 'Send { confirm: true } to delete.' }) }),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/user/request-deletion', 3, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Send { confirm: true } to delete.' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  try {
    const before = await db.collection('users').doc(uid).get().catch(() => null);
    await db.collection('users').doc(uid).set(
      {
        status: 'deleted',
        deleted: true,
        deletedAt: new Date(),
        deletionReason: parsed.data.reason ?? 'user-requested',
      },
      { merge: true },
    );
    // Reserve the number so it can never re-register (soft-delete design).
    try {
      const phone = String(before?.data()?.phone ?? before?.data()?.phoneNumber ?? '').replace(/^\+/, '').replace(/[\s\-()]/g, '');
      if (/^\d{8,15}$/.test(phone)) {
        const { reservePhone } = await import('@/lib/otp/store');
        await reservePhone(phone, 'deleted');
      }
    } catch {
      // best-effort reservation
    }
    await adminAuth.revokeRefreshTokens(uid).catch(() => null);
    await adminAuth.updateUser(uid, { disabled: true }).catch(() => null);
    try {
      await db.collection('audit_logs').add({
        action: 'user:request-deletion',
        actor_id: uid,
        target_id: uid,
        target_type: 'user',
        details: {},
        created_at: new Date(),
      });
    } catch {
      // best-effort
    }
    return NextResponse.json({ success: true, message: 'Account deleted.' });
  } catch (err) {
    return NextResponse.json({ error: 'DELETE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
