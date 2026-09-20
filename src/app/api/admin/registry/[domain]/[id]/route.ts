/**
 * PATCH / DELETE /api/admin/registry/:domain/:id — mutate one registry row.
 * Mutations are audit-logged. Delete is only allowed where the domain opts in.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DOMAINS: Record<string, { collection: string; allowDelete: boolean }> = {
  'ip-blocklist': { collection: 'ip_blocklist', allowDelete: true },
  'rate-limits': { collection: 'rate_limit_rules', allowDelete: true },
  'payment-providers': { collection: 'payment_providers', allowDelete: false },
  'payment-routing': { collection: 'payment_routing_rules', allowDelete: true },
};

const BodySchema = z.record(z.string(), z.unknown());

async function audit(actor: string, action: string, domain: string, targetId: string, details: unknown) {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `registry:${action}`,
      actor_id: actor,
      target_id: targetId,
      target_type: domain,
      details: details ?? {},
      created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}

export const PATCH = withAdminAuth(
  async (request: NextRequest, auth: AuthContext, ctx?: { params: { domain: string; id: string } }) => {
    const domain = ctx?.params.domain ? DOMAINS[ctx.params.domain] : undefined;
    if (!domain) return NextResponse.json({ error: 'UNKNOWN_DOMAIN' }, { status: 404 });
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
    }
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
    await db.collection(domain.collection).doc(ctx!.params.id).set(
      { ...parsed.data, updatedBy: auth.uid, updatedAt: new Date() },
      { merge: true },
    );
    await audit(auth.uid, 'update', ctx!.params.domain, ctx!.params.id, parsed.data);
    return NextResponse.json({ success: true });
  },
  'settings',
);

export const DELETE = withAdminAuth(
  async (_request: NextRequest, auth: AuthContext, ctx?: { params: { domain: string; id: string } }) => {
    const domain = ctx?.params.domain ? DOMAINS[ctx.params.domain] : undefined;
    if (!domain) return NextResponse.json({ error: 'UNKNOWN_DOMAIN' }, { status: 404 });
    if (!domain.allowDelete) {
      return NextResponse.json({ error: 'DELETE_DISABLED', message: 'Deactivate instead of deleting.' }, { status: 403 });
    }
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
    await db.collection(domain.collection).doc(ctx!.params.id).delete();
    await audit(auth.uid, 'delete', ctx!.params.domain, ctx!.params.id, {});
    return NextResponse.json({ success: true });
  },
  'settings',
);
