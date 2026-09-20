/**
 * Vault guard (Phase 6, server-only).
 *
 * `integrations:manage` holders OR super_admins (flag-based, not just '*').
 * Callers still present a valid Firebase session; super_admin-by-default is
 * enforced HERE, not in Firestore role docs.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveAdminContext, verifyToken } from '@/lib/api-auth';

export interface VaultCaller {
  uid: string;
  email: string;
}

export async function requireVaultAdmin(request: NextRequest): Promise<VaultCaller | NextResponse> {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const ctx = await resolveAdminContext(tokenResult.decoded.uid);
  if (!ctx) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Not an admin account.' }, { status: 403 });
  }
  const ok = ctx.isSuperAdmin || ctx.permissions.includes('*') || ctx.permissions.includes('integrations:manage');
  if (!ok) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Missing permission: integrations:manage' }, { status: 403 });
  }
  return { uid: ctx.uid, email: ctx.email };
}

export async function auditVault(actor: string, action: string, details: Record<string, unknown>): Promise<void> {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `integrations:${action}`,
      actor_id: actor,
      target_id: null,
      target_type: 'integration_credentials',
      details, // metadata only — NEVER secret values
      created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}
