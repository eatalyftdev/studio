/**
 * Country-Currency Map editor (Phase 3) — Supabase `country_currency_map`.
 *   GET  — full map ordered by country.
 *   POST — upsert { countryCode, defaultCurrency, isSupported? }.
 *          Currency must exist and be active in `currencies`.
 * Auth: `currencies:manage` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async () => {
  try {
    const { data, error } = await supabaseAdmin
      .from('country_currency_map')
      .select('country_code, country_name, default_currency, is_supported, updated_at')
      .order('country_code', { ascending: true });
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: data ?? [] });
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

export const POST = withAdminAuth(async (request: NextRequest) => {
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
    const { data: cur } = await supabaseAdmin
      .from('currencies')
      .select('code')
      .eq('code', currency)
      .eq('is_active', true)
      .maybeSingle();
    if (!cur) return NextResponse.json({ error: 'UNKNOWN_CURRENCY' }, { status: 400 });
    const { error } = await supabaseAdmin.from('country_currency_map').upsert(
      {
        country_code: code,
        country_name: parsed.data.countryName ?? code,
        default_currency: currency,
        is_supported: parsed.data.isSupported ?? false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'country_code' },
    );
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: 'MAP_SAVE_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'currencies:manage');
