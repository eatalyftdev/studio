/**
 * KYC settings (Phase 5) — tiers, limits, retention, attempts, cooldown.
 *
 *   GET  — knobs (app_settings kyc_*) + full kyc_tier_limits collection.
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
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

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
  const db = getAdminFirestore();
  let knobs: Record<string, unknown> = {};
  let limits: Array<Record<string, unknown>> = [];
  if (db) {
    const [settingsSnap, limitsSnap] = await Promise.all([
      db.collection('app_settings').where('key', 'in', [...KNOB_KEYS]).get(),
      db.collection('kyc_tier_limits').orderBy('tier', 'asc').get(),
    ]);
    for (const r of settingsSnap.docs) {
      const row = r.data() as { key: string; value: unknown };
      knobs[row.key] = row.value;
    }
    limits = limitsSnap.docs.map((d) => d.data() as Record<string, unknown>);
  }
  return NextResponse.json({ knobs, limits });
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
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  if (knobs) {
    for (const [k, appKey] of Object.entries(KNOB_MAP)) {
      const v = (knobs as Record<string, unknown>)[k];
      if (v !== undefined) {
        await db.collection('app_settings').doc(appKey).set(
          { key: appKey, value: String(v), description: 'KYC knob (admin console)' },
          { merge: true },
        );
      }
    }
    if (knobs.serviceMinTier) {
      await db.collection('app_settings').doc('kyc_service_min_tier').set(
        { key: 'kyc_service_min_tier', value: knobs.serviceMinTier, description: 'Per-service KYC min tiers' },
        { merge: true },
      );
    }
  }
  if (limits) {
    const batch = db.batch();
    for (const l of limits) {
      const docId = `${l.tier}_${l.currency}_${l.service}`;
      batch.set(db.collection('kyc_tier_limits').doc(docId), {
        tier: l.tier,
        currency_code: l.currency.toUpperCase(),
        service: l.service,
        daily_max_minor: l.dailyMax,
        monthly_max_minor: l.monthlyMax,
        max_single_minor: l.singleMax,
        updated_by: auth.uid,
        updated_at: new Date().toISOString(),
      }, { merge: true });
    }
    await batch.commit();
  }

  try {
    await writeAdminAuditLog({
      actorUid: auth.uid,
      action: 'kyc:settings:update',
      targetType: 'kyc_settings',
      details: { knobs: !!knobs, limitRows: limits?.length ?? 0 },
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'kyc:configure');
