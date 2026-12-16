/**
 * DELETE /api/admin/integrations/credentials/[id] — soft-revoke a vault row.
 *
 * The row is kept (is_active=false, status revoked) for audit; values are
 * never returned. Requires a fresh `X-Vault-Unlock` token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { requireVaultAdmin, auditVault } from '@/lib/integrations/guard';
import { verifyUnlockToken } from '@/lib/integrations/unlock';
import { clearCredentialCache } from '@/lib/kyc/credentials';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const caller = await requireVaultAdmin(request);
  if (caller instanceof NextResponse) return caller;
  const token = request.headers.get('x-vault-unlock')?.trim() ?? '';
  if (!token || !verifyUnlockToken(caller.uid, token)) {
    return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 401 });
  }
  const { id } = await context.params;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  try {
    const rowSnap = await db.collection('integration_credentials').doc(id).get();
    if (!rowSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const row = rowSnap.data() as Record<string, string>;
    await db.collection('integration_credentials').doc(id).update({ is_active: false, status: 'revoked', updated_at: new Date().toISOString() });
    clearCredentialCache();
    await auditVault(caller.uid, 'revoke', { ...row, id });
    try {
      await writeAdminAuditLog({
        actorUid: caller.uid,
        action: 'integrations:revoke',
        targetType: 'integration_credential',
        targetId: id,
        details: { ...row },
      });
    } catch {
      // best-effort
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'VAULT_REVOKE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
