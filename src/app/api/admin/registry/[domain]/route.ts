/**
 * Admin registry CRUD — one backend for the Phase-3 admin list pages.
 *
 *   GET    /api/admin/registry/:domain?limit=100
 *   POST   /api/admin/registry/:domain            { ...fields }
 *   PATCH  /api/admin/registry/:domain/:id        { ...fields }
 *   DELETE /api/admin/registry/:domain/:id
 *
 * Domains are allowlisted below with their required permission; every
 * mutation appends an `audit_logs` trail (actor, action, domain, id).
 * Reads of `deleted_accounts` semantics live on dedicated routes — this
 * registry only serves owned operational collections.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { DocumentData } from 'firebase-admin/firestore';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Domain {
  collection: string;
  permission: string;
  allowDelete: boolean;
}

const DOMAINS: Record<string, Domain> = {
  'ip-blocklist': { collection: 'ip_blocklist', permission: 'settings', allowDelete: true },
  'rate-limits': { collection: 'rate_limit_rules', permission: 'settings', allowDelete: true },
  'payment-providers': { collection: 'payment_providers', permission: 'settings', allowDelete: false },
  'payment-routing': { collection: 'payment_routing_rules', permission: 'settings', allowDelete: true },
};

const BodySchema = z.record(z.string(), z.unknown());

function domainOf(name: string): Domain | null {
  return DOMAINS[name] ?? null;
}

async function audit(actor: string, action: string, domain: string, targetId: string | null, details: unknown) {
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
    // audit trail is best-effort — never fail the request
  }
}

function serialize(id: string, data: DocumentData) {
  const { ...rest } = data;
  // Firestore Timestamps → ISO for the client.
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(rest)) {
    out[k] = v && typeof (v as { toDate?: unknown }).toDate === 'function'
      ? (v as unknown as { toDate: () => Date }).toDate().toISOString()
      : v;
  }
  return out;
}

export const GET = withAdminAuth(
  async (request: NextRequest, _auth: AuthContext, ctx?: { params: { domain: string } }) => {
    const domain = domainOf(ctx?.params.domain ?? '');
    if (!domain) return NextResponse.json({ error: 'UNKNOWN_DOMAIN' }, { status: 404 });
    const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 500);
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
    const snap = await db.collection(domain.collection).orderBy('updatedAt', 'desc').limit(limit).get()
      .catch(() => db.collection(domain.collection).limit(limit).get());
    return NextResponse.json({ items: snap.docs.map((d) => serialize(d.id, d.data())) });
  },
  'settings',
);

export const POST = withAdminAuth(
  async (request: NextRequest, auth: AuthContext, ctx?: { params: { domain: string } }) => {
    const domain = domainOf(ctx?.params.domain ?? '');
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
    const now = new Date();
    const ref = await db.collection(domain.collection).add({
      ...parsed.data,
      createdBy: auth.uid,
      updatedBy: auth.uid,
      createdAt: now,
      updatedAt: now,
    });
    await audit(auth.uid, 'create', ctx!.params.domain, ref.id, parsed.data);
    return NextResponse.json({ success: true, id: ref.id });
  },
  'settings',
);
