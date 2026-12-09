/**
 * OTP knobs (Phase 1) — admin-editable app_settings with safe defaults.
 * Short in-memory cache; the admin console busts it by waiting ≤60s.
 */
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';

export interface OtpKnobs {
  length: number;
  expiryMinutes: number;
  resendCooldownSec: number;
  maxAttempts: number;
  maxSends10m: number;
  maxDeviceSends10m: number;
  requireIntegrity: boolean;
  blockHours: number[];
  allowedCountries: string[];
  channelPriority: Array<'whatsapp' | 'sms' | 'email'>;
  templateEn: string;
  templateFr: string;
  dailySpendCap: number;
  disposablePrefixes: string[];
  whitelistPhones: string[];
  costPerSend: number;
}

const DEFAULTS: OtpKnobs = {
  length: 6,
  expiryMinutes: 5,
  resendCooldownSec: 60,
  maxAttempts: 5,
  maxSends10m: 3,
  maxDeviceSends10m: 10,
  requireIntegrity: false,
  blockHours: [1, 6, 24],
  allowedCountries: ['CM', 'GA', 'GQ', 'TD', 'CF', 'CG', 'NG', 'SN', 'CI', 'GH', 'BJ', 'TG', 'ML', 'BF', 'NE'],
  channelPriority: ['whatsapp', 'sms', 'email'],
  templateEn: 'eatalyft_otp',
  templateFr: 'eatalyft_otp_fr',
  dailySpendCap: 500,
  disposablePrefixes: [],
  whitelistPhones: [],
  costPerSend: 0.03,
};

let cache: { knobs: OtpKnobs; expires: number } | null = null;

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function strArray(v: unknown, fallback: string[]): string[] {
  if (Array.isArray(v)) return v.map(String);
  try {
    const parsed: unknown = JSON.parse(String(v));
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // fall through
  }
  return fallback;
}

export async function loadOtpKnobs(): Promise<OtpKnobs> {
  if (cache && cache.expires > Date.now()) return cache.knobs;
  const knobs = { ...DEFAULTS };
  try {
    const rows = await dbQuery<(RowDataPacket & { key: string; value: unknown })[]>(
      "SELECT \`key\`,\`value\` FROM app_settings WHERE LEFT(\`key\`,4)='otp_'",
    );
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    if (map.otp_length !== undefined) knobs.length = Math.min(Math.max(num(map.otp_length, 6), 4), 8);
    if (map.otp_expiry_minutes !== undefined) knobs.expiryMinutes = num(map.otp_expiry_minutes, 5);
    if (map.otp_resend_cooldown_sec !== undefined) knobs.resendCooldownSec = num(map.otp_resend_cooldown_sec, 60);
    if (map.otp_max_attempts !== undefined) knobs.maxAttempts = num(map.otp_max_attempts, 5);
    if (map.otp_max_sends_10m !== undefined) knobs.maxSends10m = num(map.otp_max_sends_10m, 3);
    if (map.otp_max_device_sends_10m !== undefined) knobs.maxDeviceSends10m = num(map.otp_max_device_sends_10m, 10);
    knobs.requireIntegrity = String(map.otp_require_integrity ?? 'false').toLowerCase() === 'true';
    if (map.otp_block_hours !== undefined) {
      const arr = strArray(map.otp_block_hours, []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
      if (arr.length > 0) knobs.blockHours = arr;
    }
    knobs.allowedCountries = strArray(map.otp_allowed_countries, DEFAULTS.allowedCountries);
    const chans = strArray(map.otp_channel_priority, []).filter((c): c is 'whatsapp' | 'sms' | 'email' =>
      c === 'whatsapp' || c === 'sms' || c === 'email');
    if (chans.length > 0) knobs.channelPriority = chans;
    if (typeof map.otp_template_en === 'string') knobs.templateEn = map.otp_template_en;
    if (typeof map.otp_template_fr === 'string') knobs.templateFr = map.otp_template_fr;
    if (map.otp_daily_spend_cap !== undefined) knobs.dailySpendCap = num(map.otp_daily_spend_cap, 500);
    knobs.disposablePrefixes = strArray(map.otp_disposable_prefixes, []);
    knobs.whitelistPhones = strArray(map.otp_whitelist_phones, []).map((p) => p.replace(/\D/g, '')).filter(Boolean);
    if (map.otp_cost_per_send !== undefined) knobs.costPerSend = num(map.otp_cost_per_send, 0.03);
  } catch {
    // defaults
  }
  cache = { knobs, expires: Date.now() + 60_000 };
  return knobs;
}

export function bustOtpKnobs(): void {
  cache = null;
}
