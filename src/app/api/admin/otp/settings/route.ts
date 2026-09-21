/**
 * OTP settings (Phase 6) — all knobs, audited writes.
 *   GET  → { knobs } (raw values for the form)
 *   POST → { knobs: { partial } } (validated ranges, allowlists parsed)
 * Auth: GET `otp:view`, POST `otp:manage`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { bustOtpKnobs, loadOtpKnobs } from '@/lib/otp/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async () => {
  const knobs = await loadOtpKnobs();
  return NextResponse.json({ knobs });
}, 'otp:view');

const BodySchema = z.object({
  knobs: z.object({
    length: z.number().int().min(4).max(8).optional(),
    expiryMinutes: z.number().int().min(1).max(30).optional(),
    resendCooldownSec: z.number().int().min(10).max(600).optional(),
    maxAttempts: z.number().int().min(1).max(10).optional(),
    maxSends10m: z.number().int().min(1).max(20).optional(),
    maxDeviceSends10m: z.number().int().min(1).max(50).optional(),
    requireIntegrity: z.boolean().optional(),
    blockHours: z.array(z.number().min(0.25).max(168)).min(1).max(5).optional(),
    allowedCountries: z.array(z.string().length(2)).max(100).optional(),
    channelPriority: z.array(z.enum(['whatsapp', 'sms', 'email'])).min(1).max(3).optional(),
    templateEn: z.string().min(1).max(128).optional(),
    templateFr: z.string().min(1).max(128).optional(),
    dailySpendCap: z.number().int().min(1).max(100000).optional(),
    costPerSend: z.number().min(0).max(10).optional(),
    disposablePrefixes: z.array(z.string().max(12)).max(200).optional(),
    whitelistPhones: z.array(z.string().max(20)).max(200).optional(),
  }),
});

const KEY_MAP: Record<string, string> = {
  length: 'otp_length',
  expiryMinutes: 'otp_expiry_minutes',
  resendCooldownSec: 'otp_resend_cooldown_sec',
  maxAttempts: 'otp_max_attempts',
  maxSends10m: 'otp_max_sends_10m',
  maxDeviceSends10m: 'otp_max_device_sends_10m',
  requireIntegrity: 'otp_require_integrity',
  blockHours: 'otp_block_hours',
  allowedCountries: 'otp_allowed_countries',
  channelPriority: 'otp_channel_priority',
  templateEn: 'otp_template_en',
  templateFr: 'otp_template_fr',
  dailySpendCap: 'otp_daily_spend_cap',
  costPerSend: 'otp_cost_per_send',
  disposablePrefixes: 'otp_disposable_prefixes',
  whitelistPhones: 'otp_whitelist_phones',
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

  for (const [k, v] of Object.entries(parsed.data.knobs)) {
    const appKey = KEY_MAP[k];
    if (!appKey) continue;
    const value = typeof v === 'boolean' ? String(v) : Array.isArray(v) ? JSON.stringify(v) : String(v);
    const { error } = await supabaseAdmin.from('app_settings').upsert(
      { key: appKey, value, description: 'OTP knob (admin console)' },
      { onConflict: 'key' },
    );
    if (error) return NextResponse.json({ error: 'SAVE_FAILED', message: error.message }, { status: 500 });
  }
  bustOtpKnobs();
  try {
    const db = getAdminFirestore();
    if (db) {
      await db.collection('audit_logs').add({
        action: 'otp:settings:update',
        actor_id: auth.uid,
        target_id: null,
        target_type: 'otp_settings',
        details: { keys: Object.keys(parsed.data.knobs) },
        created_at: new Date(),
      });
    }
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'otp:manage');
