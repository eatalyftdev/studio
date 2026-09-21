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
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, details: unknown) {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `locations:${action}`, actor_id: actor, target_id: null, target_type: 'locations',
      details: details ?? {}, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const domain = p.get('domain') || 'countries';
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 200), 1), 500);
  try {
    if (domain === 'countries') {
      const { data, error } = await supabaseAdmin.from('countries').select('*').order('name').limit(limit);
      if (error) throw new Error(error.message);
      await audit(auth.uid, 'view', { domain, count: (data ?? []).length });
      return NextResponse.json({ items: data ?? [] });
    }
    if (domain === 'cities') {
      let q = supabaseAdmin.from('cities').select('*').order('name').limit(limit);
      const country = (p.get('country') || '').toUpperCase();
      if (country) q = q.eq('country_code', country);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      await audit(auth.uid, 'view', { domain, count: (data ?? []).length });
      return NextResponse.json({ items: data ?? [] });
    }
    if (domain === 'neighborhoods') {
      let q = supabaseAdmin.from('neighborhoods').select('*').order('name').limit(limit);
      const city = p.get('city') || '';
      if (city) q = q.eq('city_id', city);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      await audit(auth.uid, 'view', { domain, count: (data ?? []).length });
      return NextResponse.json({ items: data ?? [] });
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

  try {
    if (b.domain === 'countries') {
      if (b.action === 'toggle') {
        if (!b.code) return NextResponse.json({ error: 'MISSING_CODE' }, { status: 400 });
        const { error } = await supabaseAdmin.from('countries').update({ is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString() }).eq('code', b.code.toUpperCase());
        if (error) throw new Error(error.message);
      } else {
        if (!b.code || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        const { error } = await supabaseAdmin.from('countries').upsert({
          code: b.code.toUpperCase(), name: b.name, currency_code: (b.currency_code ?? 'XAF').toUpperCase(),
          is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString(),
        }, { onConflict: 'code' });
        if (error) throw new Error(error.message);
      }
    } else if (b.domain === 'cities') {
      if (b.action === 'toggle') {
        if (!b.id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });
        const { error } = await supabaseAdmin.from('cities').update({ is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString() }).eq('id', b.id);
        if (error) throw new Error(error.message);
      } else {
        if (!b.country_code || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        const { error } = await supabaseAdmin.from('cities').upsert({
          country_code: b.country_code.toUpperCase(), name: b.name, lat: b.lat ?? null, lng: b.lng ?? null,
          is_enabled: b.is_enabled ?? true, updated_at: new Date().toISOString(),
        }, { onConflict: 'country_code,name' });
        if (error) throw new Error(error.message);
      }
    } else {
      if (b.action === 'toggle') {
        if (!b.id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });
        const { error } = await supabaseAdmin.from('neighborhoods').update({ is_enabled: b.is_enabled ?? true }).eq('id', b.id);
        if (error) throw new Error(error.message);
      } else {
        if (!b.city_id || !b.name) return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
        const { error } = await supabaseAdmin.from('neighborhoods').upsert(
          { city_id: b.city_id, name: b.name, is_enabled: b.is_enabled ?? true },
          { onConflict: 'city_id,name' },
        );
        if (error) throw new Error(error.message);
      }
    }
    await audit(auth.uid, `${b.domain}:${b.action}`, b);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'SAVE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');
