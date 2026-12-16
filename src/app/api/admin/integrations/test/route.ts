/**
 * POST /api/admin/integrations/test — connection test (Phase 6).
 *
 * Requires a fresh `X-Vault-Unlock` token (it exercises the secret).
 * Didit: free 404-probe — GET decision on a dummy id; 401 = bad key,
 * 404 = key valid, anything else = inconclusive. Other providers: stored +
 * decryptable presence check (honest "no live test" result). The outcome is
 * recorded on the provider's primary key row; secret values never respond.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { requireVaultAdmin, auditVault } from '@/lib/integrations/guard';
import { verifyUnlockToken } from '@/lib/integrations/unlock';
import { getCredential } from '@/lib/kyc/credentials';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  provider: z.string().min(1).max(64),
  environment: z.enum(['sandbox', 'production']),
});

async function testDidit(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(
      'https://verification.didit.me/v3/session/00000000-0000-0000-0000-000000000000/decision/',
      { headers: { 'x-api-key': apiKey }, signal: controller.signal, cache: 'no-store' },
    );
    if (res.status === 401) return { ok: false, message: 'Invalid API key (401).' };
    if (res.status === 404) return { ok: true, message: 'Key valid (probe returned 404, no credits spent).' };
    return { ok: false, message: `Inconclusive probe (HTTP ${res.status}).` };
  } catch (err) {
    return { ok: false, message: `Probe failed: ${(err as Error)?.message ?? 'network'}` };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/admin/integrations/test', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const caller = await requireVaultAdmin(request);
  if (caller instanceof NextResponse) return caller;
  const token = request.headers.get('x-vault-unlock')?.trim() ?? '';
  if (!token || !verifyUnlockToken(caller.uid, token)) {
    return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { provider, environment } = parsed.data;

  let result: { ok: boolean; message: string };
  if (provider === 'didit') {
    const apiKey = await getCredential('didit', environment, 'api_key');
    if (!apiKey) {
      result = { ok: false, message: 'No API key stored for this environment.' };
    } else {
      result = await testDidit(apiKey);
    }
  } else {
    const present = await getCredential(provider, environment, 'api_key');
    result = present
      ? { ok: true, message: 'Credential stored and decryptable (no live probe defined for this provider).' }
      : { ok: false, message: 'No API key stored for this environment.' };
  }

  const db = getAdminFirestore();
  if (db) {
    const docId = `${provider}:${environment}:api_key`;
    await db.collection('integration_credentials').doc(docId).update({
      last_tested_at: new Date().toISOString(),
      last_test_ok: result.ok,
      updated_at: new Date().toISOString(),
    }).catch(() => {});
  }
  await auditVault(caller.uid, 'test', { provider, environment, ok: result.ok });
  try {
    await writeAdminAuditLog({
      actorUid: caller.uid,
      action: 'integrations:test',
      targetType: 'integration_credential',
      details: { provider, environment, ok: result.ok },
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: result.ok, ...result });
}
