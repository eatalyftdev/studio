/**
 * KYC settings (Phase 5) — tiers, limits, retention, attempts, cooldown.
 *
 *   GET  — knobs (app_settings kyc_*) + full kyc_tier_limits table.
 *   POST — { knobs?: {maxAttempts, cooldownHours, retentionDays, serviceMinTier?},
 *            limits?: [{tier, currency, service, dailyMax, monthlyMax, singleMax}] }
 *          upserts both stores. Workflow IDs/keys live in Third-Party
 *          Configuration (vault), NOT here — this page links there.
 *
 * Auth: GET `kyc:view`, POST `kyc:configure`. POST is audit-logged.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KNOB_KEYS = [
  'kyc_max_attempts',
  'kyc_cooldown_hours',
  'kyc_retention_days',
  'kyc_reverify_on_expire',
  'kyc_service_min_tier',
] as const;

export const GET = withAdminAuth(async () => {
  const [{ data: settings }, { data: limits }] = await Promise.all([
    supabaseAdmin.from('app_settings').select('key, value').in('key', [...KNOB_KEYS]),
    supabaseAdmin.from('kyc_tier_limits').select('*').order('tier', { ascending: true }),
  ]);
  const knobs: Record<string, unknown> = {};
  for (const r of ((settings ?? []) as Array<{ key: string; value: unknown }>)) knobs[r.key] = r.value;
  return NextResponse.json({ knobs, limits: limits ?? [] });
}, 'kyc:view');

const LimitSchema = z.object({
  tier: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  currency: z.string().length(3),
  service: z.string().min(1).max(32),
  dailyMax: z.number().int().min(0).nullable(),
  monthlyMax: z.number().int().min(0).nullable(),
  singleMax: z.number().int().min(0).nullable(),
});

const BodySchema = z.object({
  knobs: z.object({
    maxAttempts: z.number().int().min(1).max(10).optional(),
    cooldownHours: z.number().int().min(1).max(720).optional(),
    retentionDays: z.number().int().min(30).max(3650).optional(),
    serviceMinTier: z.record(z.string(), z.number().int().min(0).max(2)).optional(),
  }).optional(),
  limits: z.array(LimitSchema).max(60).optional(),
});

const KNOB_MAP: Record<string, string> = {
  maxAttempts: 'kyc_max_attempts',
  cooldownHours: 'kyc_cooldown_hours',
  retentionDays: 'kyc_retention_days',
};

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { knobs, limits } = parsed.data;
  if (knobs) {
    for (const [k, appKey] of Object.entries(KNOB_MAP)) {
      const v = (knobs as Record<string, unknown>)[k];
      if (v !== undefined) {
        const { error } = await supabaseAdmin.from('app_settings').upsert(
          { key: appKey, value: String(v), description: 'KYC knob (admin console)' },
          { onConflict: 'key' },
        );
        if (error) return NextResponse.json({ error: 'KNOB_SAVE_FAILED', message: error.message }, { status: 500 });
      }
    }
    if (knobs.serviceMinTier) {
      const { error } = await supabaseAdmin.from('app_settings').upsert(
        { key: 'kyc_service_min_tier', value: knobs.serviceMinTier, description: 'Per-service KYC min tiers' },
        { onConflict: 'key' },
      );
      if (error) return NextResponse.json({ error: 'KNOB_SAVE_FAILED', message: error.message }, { status: 500 });
    }
  }
  if (limits) {
    for (const l of limits) {
      const { error } = await supabaseAdmin.from('kyc_tier_limits').upsert(
        {
          tier: l.tier,
          currency_code: l.currency.toUpperCase(),
          service: l.service,
          daily_max_minor: l.dailyMax,
          monthly_max_minor: l.monthlyMax,
          max_single_minor: l.singleMax,
          updated_by: auth.uid,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tier,currency_code,service' },
      );
      if (error) return NextResponse.json({ error: 'LIMIT_SAVE_FAILED', message: error.message }, { status: 500 });
    }
  }

  try {
    const db = getAdminFirestore();
    if (db) {
      await db.collection('audit_logs').add({
        action: 'kyc:settings:update',
        actor_id: auth.uid,
        target_id: null,
        target_type: 'kyc_settings',
        details: { knobs: !!knobs, limitRows: limits?.length ?? 0 },
        created_at: new Date(),
      });
    }
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'kyc:configure');
