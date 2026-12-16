/**
 * Country-Currency Map editor (Phase 3) — Firestore `country_currency_map`.
 *   GET  — full map ordered by country.
 *   POST — upsert { countryCode, defaultCurrency, isSupported? }.
 *          Currency must exist and be active in `currencies`.
 * Auth: `currencies:manage` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, details: unknown) {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: `currencies:${action}`,
      targetType: 'country_currency_map',
      details: (details ?? {}) as Record<string, unknown>,
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth) => {
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ items: [] });
    const snap = await db.collection('country_currency_map').orderBy('country_code', 'asc').get();
    const items = snap.docs.map((d) => d.data());
    await audit(auth.uid, 'view', { count: items.length });
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ error: 'MAP_UNAVAILABLE', message: (err as Error)?.message }, { status: 503 });
  }
}, 'currencies:view');

const BodySchema = z.object({
  countryCode: z.string().length(2),
  countryName: z.string().min(2).max(80).optional(),
  defaultCurrency: z.string().length(3),
  isSupported: z.boolean().optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const code = parsed.data.countryCode.toUpperCase();
  const currency = parsed.data.defaultCurrency.toUpperCase();
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
    const curSnap = await db.collection('currencies').where('code', '==', currency).where('is_active', '==', true).limit(1).get();
    if (curSnap.empty) return NextResponse.json({ error: 'UNKNOWN_CURRENCY' }, { status: 400 });
    await db.collection('country_currency_map').doc(code).set({
      country_code: code,
      country_name: parsed.data.countryName ?? code,
      default_currency: currency,
      is_supported: parsed.data.isSupported ?? false,
      updated_at: new Date().toISOString(),
    }, { merge: true });
    await audit(auth.uid, 'upsert', { countryCode: code, defaultCurrency: currency });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'MAP_SAVE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'currencies:manage');
