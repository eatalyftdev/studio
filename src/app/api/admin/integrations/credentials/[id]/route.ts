/**
 * DELETE /api/admin/integrations/credentials/[id] — soft-revoke a vault row.
 *
 * The row is kept (is_active=false, status revoked) for audit; values are
 * never returned. Requires a fresh `X-Vault-Unlock` token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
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
  try {
    const { data: row } = await supabaseAdmin.from('integration_credentials').select('provider, environment, key_name').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { error } = await supabaseAdmin.from('integration_credentials').update({ is_active: false, status: 'revoked', updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw new Error(error.message);
    clearCredentialCache();
    await auditVault(caller.uid, 'revoke', { ...(row as Record<string, string>), id });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'VAULT_REVOKE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
