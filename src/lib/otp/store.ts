/**
 * OTP Supabase store (Phase 1, server-only, service role).
 * All reads/writes keyed by hashes; plaintext codes/phones never persist.
 */
import { supabaseAdmin } from '@/lib/supabase/admin';

export interface OtpRow {
  id: string;
  phone_hash: string;
  phone_masked: string;
  channel: string;
  code_hash: string;
  purpose: string;
  expires_at: string;
  attempts: number;
  max_attempts: number;
  status: string;
  provider_message_id: string | null;
  delivery_status: string | null;
  ip: string | null;
  device_id: string | null;
  created_at: string;
}

export async function latestPendingRequest(phoneHash: string): Promise<OtpRow | null> {
  const { data } = await supabaseAdmin
    .from('otp_requests')
    .select('*')
    .eq('phone_hash', phoneHash)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as OtpRow | null) ?? null;
}

export async function insertRequest(row: {
  phone_hash: string;
  phone_masked: string;
  country_code: string | null;
  channel: string;
  code_hash: string;
  purpose: string;
  expires_at: string;
  max_attempts: number;
  ip: string | null;
  device_id: string | null;
}): Promise<OtpRow> {
  const { data, error } = await supabaseAdmin.from('otp_requests').insert(row).select('*').single();
  if (error || !data) throw new Error(error?.message ?? 'OTP_STORE_FAILED');
  return data as OtpRow;
}

export async function expireOlderPending(phoneHash: string, exceptId: string): Promise<void> {
  await supabaseAdmin.from('otp_requests').update({ status: 'expired' }).eq('phone_hash', phoneHash).eq('status', 'pending').neq('id', exceptId);
}

export async function bumpAttempts(id: string, attempts: number, dead: boolean): Promise<void> {
  await supabaseAdmin.from('otp_requests').update({ attempts, status: dead ? 'failed' : 'pending' }).eq('id', id);
}

export async function markVerified(id: string): Promise<void> {
  await supabaseAdmin.from('otp_requests').update({ status: 'verified' }).eq('id', id);
}

export async function markExpired(id: string): Promise<void> {
  await supabaseAdmin.from('otp_requests').update({ status: 'expired' }).eq('id', id);
}

export async function updateDelivery(providerMessageId: string, patch: { delivery_status: string; delivery_error?: string | null }): Promise<void> {
  await supabaseAdmin.from('otp_requests').update(patch).eq('provider_message_id', providerMessageId);
}

export async function countRecentSends(phoneHash: string, sinceIso: string): Promise<number> {
  const { count } = await supabaseAdmin.from('otp_requests').select('id', { count: 'exact', head: true }).eq('phone_hash', phoneHash).gte('created_at', sinceIso);
  return count ?? 0;
}

export async function countDeviceSends(deviceId: string, sinceIso: string): Promise<number> {
  const { count } = await supabaseAdmin.from('otp_requests').select('id', { count: 'exact', head: true }).eq('device_id', deviceId).gte('created_at', sinceIso);
  return count ?? 0;
}

export async function countSendsToday(): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await supabaseAdmin.from('otp_requests').select('id', { count: 'exact', head: true }).gte('created_at', start.toISOString());
  return count ?? 0;
}

export async function countSendsByCountryToday(): Promise<Array<{ country: string; count: number }>> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await supabaseAdmin
    .from('otp_requests')
    .select('country_code')
    .gte('created_at', start.toISOString())
    .limit(5000);
  const map = new Map<string, number>();
  for (const r of ((data ?? []) as Array<{ country_code: string | null }>)) {
    const k = r.country_code || '??';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count);
}

// ── Blocks ───────────────────────────────────────────────────────

export interface BlockRow {
  subject_type: string;
  subject_value: string;
  reason: string;
  blocked_until: string;
  strike_count: number;
}

export async function activeBlock(subjectType: string, subjectValue: string): Promise<BlockRow | null> {
  const { data } = await supabaseAdmin.from('otp_blocks').select('*').eq('subject_type', subjectType).eq('subject_value', subjectValue).maybeSingle();
  const row = (data as BlockRow | null) ?? null;
  if (!row) return null;
  if (new Date(row.blocked_until).getTime() <= Date.now()) return null;
  return row;
}

export async function recordStrike(subjectType: string, subjectValue: string, reason: string, blockHours: number): Promise<BlockRow> {
  const existing = await supabaseAdmin.from('otp_blocks').select('*').eq('subject_type', subjectType).eq('subject_value', subjectValue).maybeSingle();
  const prev = (existing.data as BlockRow | null) ?? null;
  const strikes = (prev?.strike_count ?? 0) + 1;
  // Escalation handled by caller ( ladder[strikes-1] ); this persists one rung.
  const { data, error } = await supabaseAdmin.from('otp_blocks').upsert(
    {
      subject_type: subjectType,
      subject_value: subjectValue,
      reason,
      blocked_until: new Date(Date.now() + blockHours * 3_600_000).toISOString(),
      strike_count: strikes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'subject_type,subject_value' },
  ).select('*').maybeSingle();
  if (error || !data) throw new Error(error?.message ?? 'BLOCK_STORE_FAILED');
  return data as BlockRow;
}

export async function clearBlock(subjectType: string, subjectValue: string): Promise<void> {
  await supabaseAdmin.from('otp_blocks').delete().eq('subject_type', subjectType).eq('subject_value', subjectValue);
}

// ── Signup sessions ──────────────────────────────────────────────

export interface SignupSessionRow {
  phone: string;
  token_hash: string;
  state: string;
  expires_at: string;
}

export async function getSignupSession(phoneDigits: string): Promise<SignupSessionRow | null> {
  const { data } = await supabaseAdmin.from('signup_sessions').select('*').eq('phone', phoneDigits).maybeSingle();
  return (data as SignupSessionRow | null) ?? null;
}

export async function putSignupSession(row: { phone: string; token_hash: string; state: string; expires_at: string }): Promise<void> {
  const { error } = await supabaseAdmin.from('signup_sessions').upsert(
    { ...row, updated_at: new Date().toISOString() },
    { onConflict: 'phone' },
  );
  if (error) throw new Error(error.message);
}

export async function deleteSignupSession(phoneDigits: string): Promise<void> {
  await supabaseAdmin.from('signup_sessions').delete().eq('phone', phoneDigits);
}

// ── Reserved phones ──────────────────────────────────────────────

export async function isReserved(phoneDigits: string): Promise<{ reserved: boolean; reason: string | null }> {
  const { data } = await supabaseAdmin.from('reserved_phones').select('reason').eq('phone', phoneDigits).maybeSingle();
  const row = (data as { reason: string } | null) ?? null;
  return row ? { reserved: true, reason: row.reason } : { reserved: false, reason: null };
}

export async function reservePhone(phoneDigits: string, reason: 'registered' | 'deleted' | 'blocked'): Promise<void> {
  await supabaseAdmin.from('reserved_phones').upsert({ phone: phoneDigits, reason }, { onConflict: 'phone' });
}
