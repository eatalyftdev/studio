/**
 * POST /api/admin/notify/broadcast (notifications:broadcast).
 * Persistent broadcast with audience targeting:
 *   { title, body, deepLink?, audience: { roles[], country?, city? }, channels? }
 * Resolves up to 500 recipients (role collections, best-effort country/city
 * match on profile fields) and fans out via notifyEvent (dedupe-salted per
 * campaign). Test-send = audience of one (use /api/notifications/test too).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { notifyEvent } from '@/lib/notify/service';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROLE_COLLECTIONS: Record<string, string> = {
  customer: 'users',
  rider: 'riders',
  driver: 'drivers',
  delivery_agent: 'delivery_agents',
  agent: 'agents',
  vendor: 'vendors',
  admin: 'admins',
  dispatch: 'dispatch',
  handyman: 'handymen',
  nanny: 'nannies',
  creator: 'creators',
  realtor: 'realtors',
};

const BodySchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(500),
  deepLink: z.string().max(300).optional(),
  channels: z.array(z.enum(['inapp', 'webpush', 'expo', 'fcm', 'whatsapp', 'email', 'sms'])).min(1).default(['inapp', 'webpush', 'expo']),
  audience: z.object({
    roles: z.array(z.string().max(30)).min(1).max(12),
    country: z.string().length(2).optional(),
    city: z.string().max(80).optional(),
  }),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  const b = parsed.data;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const seen = new Set<string>();
  const targets: Array<{ userId: string }> = [];
  for (const role of b.audience.roles) {
    const col = ROLE_COLLECTIONS[role];
    if (!col || targets.length >= 500) continue;
    const snap = await db.collection(col).limit(200).get().catch(() => null);
    for (const d of snap?.docs ?? []) {
      if (targets.length >= 500) break;
      if (seen.has(d.id)) continue;
      const v = d.data() as Record<string, unknown>;
      if (v.status === 'deleted' || v.status === 'suspended' || v.deleted === true) continue;
      if (b.audience.country) {
        const c = String(v.countryCode ?? v.country ?? '').toUpperCase();
        if (c && c !== b.audience.country.toUpperCase()) continue;
      }
      if (b.audience.city) {
        const c = String(v.city ?? v.cityName ?? '').toLowerCase();
        if (c && c !== b.audience.city.toLowerCase()) continue;
      }
      seen.add(d.id);
      targets.push({ userId: d.id });
    }
  }

  const campaign = randomUUID();
  const reports = await notifyEvent({
    event: 'broadcast',
    entityId: campaign,
    targets,
    params: { title: b.title, body: b.body },
    channels: b.channels,
    dedupeSalt: `campaign:${campaign}`,
  }).catch(() => []);

  try {
    await db.collection('audit_logs').add({
      action: 'notifications:broadcast', actor_id: auth.uid,
      details: { campaign, title: b.title, audience: b.audience, recipients: targets.length },
      created_at: new Date(),
    });
  } catch { /* best-effort */ }

  const delivered = (reports as Array<{ docId: string | null }>).filter((r) => r.docId).length;
  return NextResponse.json({ ok: true, campaign, recipients: targets.length, delivered });
}, 'notifications:broadcast');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
