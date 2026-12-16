/**
 * Admin locations management (Phase 4).
 *   GET  /api/admin/locations?domain=countries|cities|neighborhoods&parent=
 *   POST /api/admin/locations { domain, action: create|toggle, ...fields }
 * Domains: countries {code,name,currency_code,is_enabled}, cities
 * {country_code,name,lat?,lng?,is_enabled}, neighborhoods {city_id,name,is_enabled}.
 * Auth: `content`. All mutations audited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, details: unknown) {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: `locations:${action}`,
      targetType: 'locations',
      details: (details ?? {}) as Record<string, unknown>,
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const domain = p.get('domain') || 'countries';
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 200), 1), 500);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });
  try {
    if (domain === 'countries') {
      const snap = await db.collection('countries').orderBy('name').limit(limit).get();
      await audit(auth.uid, 'view', { domain, count: snap.size });
      return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
    }
    if (domain === 'cities') {
      let q = db.collection('cities').orderBy('name').limit(limit);
      const country = (p.get('country') || '').toUpperCase();
      if (country) q = q.where('country_code', '==', country);
      const snap = await q.get();
      await audit(auth.uid, 'view', { domain, count: snap.size });
      return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
    }
    if (domain === 'neighborhoods') {
      let q = db.collection('neighborhoods').orderBy('name').limit(limit);
      const city = p.get('city') || '';
      if (city) q = q.where('city_id', '==', city);
      const snap = await q.get();
      await audit(auth.uid, 'view', { domain, count: snap.size });
      return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
    }
    return NextResponse.json({ error: 'UNKNOWN_DOMAIN' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: 'LOCATIONS_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');

const BodySchema = z.discriminatedUnion('domain', [
  z.object({
    domain: z.literal('countries'),
    action: z.enum(['create', 'toggle']),
    code: z.string().length(2).optional(),
    name: z.string().min(2).max(80).optional(),
    currency_code: z.string().length(3).optional(),
    is_enabled: z.boolean().optional(),
  }),
  z.object({
    domain: z.literal('cities'),
    action: z.enum(['create', 'toggle']),
    id: z.string().uuid().optional(),
    country_code: z.string().length(2).optional(),
    name: z.string().min(2).max(80).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    is_enabled: z.boolean().optional(),
  }),
  z.object({
    domain: z.literal('neighborhoods'),
    action: z.enum(['create', 'toggle']),
    id: z.string().uuid().optional(),
    city_id: z.string().uuid().optional(),
    name: z.string().min(2).max(80).optional(),
    is_enabled: z.boolean().optional(),
  }),
]);

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  try {
    if (b.domain === 'countries') {
      if (b.action === 'toggle') {
        if (!b.code) return NextResponse.json({ error: 'MISSING_CODE' }, { status: 400 });
        await db.collection('countries').doc(b.code.toUpperCase()).update({ is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString() });
      } else {
        if (!b.code || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        await db.collection('countries').doc(b.code.toUpperCase()).set({
          code: b.code.toUpperCase(), name: b.name, currency_code: (b.currency_code ?? 'XAF').toUpperCase(),
          is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString(),
        }, { merge: true });
      }
    } else if (b.domain === 'cities') {
      if (b.action === 'toggle') {
        if (!b.id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });
        await db.collection('cities').doc(b.id).update({ is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString() });
      } else {
        if (!b.country_code || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        const docId = `${b.country_code.toUpperCase()}_${b.name.replace(/\s+/g, '_').toLowerCase()}`;
        await db.collection('cities').doc(docId).set({
          country_code: b.country_code.toUpperCase(), name: b.name, lat: b.lat ?? null, lng: b.lng ?? null,
          is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString(),
        }, { merge: true });
      }
    } else {
      if (b.action === 'toggle') {
        if (!b.id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });
        await db.collection('neighborhoods').doc(b.id).update({ is_enabled: b.is_enabled ?? true });
      } else {
        if (!b.city_id || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        const docId = `${b.city_id}_${b.name.replace(/\s+/g, '_').toLowerCase()}`;
        await db.collection('neighborhoods').doc(docId).set(
          { city_id: b.city_id, name: b.name, is_enabled: b.is_enabled ?? true },
          { merge: true },
        );
      }
    }
    await audit(auth.uid, `${b.domain}:${b.action}`, b);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'SAVE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');
