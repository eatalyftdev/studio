/**
 * Vault writes (Phase 6) — all require a fresh `X-Vault-Unlock` token.
 *
 *   POST   /api/admin/integrations/credentials — { provider, environment,
 *            key_name, value } → encrypt (AES-256-GCM), upsert, bump version.
 *   DELETE /api/admin/integrations/credentials/[id] — soft-deactivate
 *            (row kept for audit; values never returned).
 *
 * Audited with metadata only. Cache invalidated on every write.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { PROVIDER_CATALOG } from '@/lib/integrations/catalog';
import { requireVaultAdmin, auditVault } from '@/lib/integrations/guard';
import { verifyUnlockToken } from '@/lib/integrations/unlock';
import { clearCredentialCache, encryptSecret, maskSecret } from '@/lib/kyc/credentials';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  provider: z.string().min(1).max(64),
  environment: z.enum(['sandbox', 'production']),
  key_name: z.string().min(1).max(64),
  value: z.string().min(1).max(8000),
});

function requireUnlock(request: NextRequest, uid: string): boolean {
  const token = request.headers.get('x-vault-unlock')?.trim() ?? '';
  return token.length > 0 && verifyUnlockToken(uid, token);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/admin/integrations/credentials', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const caller = await requireVaultAdmin(request);
  if (caller instanceof NextResponse) return caller;
  if (!requireUnlock(request, caller.uid)) {
    await auditVault(caller.uid, 'write:denied', { reason: 'missing-unlock' });
    return NextResponse.json({ error: 'REAUTH_REQUIRED', message: 'Fresh password re-authentication required.' }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { provider, environment, key_name, value } = parsed.data;

  const def = PROVIDER_CATALOG.find((p) => p.id === provider);
  if (!def || !def.fields.some((f) => f.key === key_name)) {
    return NextResponse.json({ error: 'UNKNOWN_KEY', message: 'Provider or key is not in the catalog.' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  try {
    const docId = `${provider}:${environment}:${key_name}`;
    const existingSnap = await db.collection('integration_credentials').doc(docId).get();
    const prev = existingSnap.exists ? existingSnap.data() as { id: string; key_version: number } : null;
    const row = {
      provider,
      environment,
      key_name,
      value_enc: encryptSecret(value),
      key_version: (prev?.key_version ?? 0) + 1,
      hint_last4: maskSecret(value),
      created_by: caller.uid,
      rotated_at: new Date().toISOString(),
      status: 'active',
      is_active: true,
      updated_at: new Date().toISOString(),
    };
    await db.collection('integration_credentials').doc(docId).set(row, { merge: true });
    clearCredentialCache();
    await auditVault(caller.uid, prev ? 'rotate' : 'create', { provider, environment, key_name, version: row.key_version });
    try {
      await writeAdminAuditLog({
        actorUid: caller.uid,
        action: prev ? 'integrations:rotate' : 'integrations:create',
        targetType: 'integration_credential',
        targetId: docId,
        details: { provider, environment, key_name, version: row.key_version },
      });
    } catch {
      // best-effort
    }
    return NextResponse.json({ success: true, hint: row.hint_last4, version: row.key_version });
  } catch (err) {
    return NextResponse.json({ error: 'VAULT_WRITE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
