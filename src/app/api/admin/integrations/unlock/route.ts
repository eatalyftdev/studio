/**
 * POST /api/admin/integrations/unlock — password re-auth for vault writes.
 *
 * Body: { password }. Verifies against Firebase (never stored/logged) and
 * issues a 10-minute uid-bound HMAC unlock token. Mutations and connection
 * tests require it as `X-Vault-Unlock`. Attempts are audit-logged WITHOUT
 * the password. Tight rate limit (5/min).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { adminAuth } from '@/lib/firebase/admin';
import { requireVaultAdmin, auditVault } from '@/lib/integrations/guard';
import { issueUnlockToken, verifyPassword } from '@/lib/integrations/unlock';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({ password: z.string().min(1).max(256) });

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/admin/integrations/unlock', 5, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const caller = await requireVaultAdmin(request);
  if (caller instanceof NextResponse) return caller;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  try {
    const fbUser = await adminAuth.getUser(caller.uid).catch(() => null);
    const email = fbUser?.email ?? caller.email;
    if (!email) {
      await auditVault(caller.uid, 'unlock:failed', { reason: 'no-email' });
      return NextResponse.json({ error: 'REAUTH_FAILED' }, { status: 401 });
    }
    const proof = await verifyPassword(email, parsed.data.password);
    if (!proof || proof.uid !== caller.uid) {
      await auditVault(caller.uid, 'unlock:failed', { reason: 'bad-password' });
      return NextResponse.json({ error: 'REAUTH_FAILED', message: 'Password did not match.' }, { status: 401 });
    }
    await auditVault(caller.uid, 'unlock:ok', {});
    return NextResponse.json({ unlockToken: issueUnlockToken(caller.uid), expiresInSeconds: 600 });
  } catch (err) {
    return NextResponse.json({ error: 'REAUTH_ERROR', message: (err as Error)?.message }, { status: 500 });
  }
}
