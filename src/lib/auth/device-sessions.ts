/**
 * @fileOverview Per-device session registry (Supabase `user_sessions`).
 *
 * The session JWT is stateless and edge-verifiable; this module is the audit and
 * revocation surface on top of it.
 *
 * Invariants:
 *  - Recording a session NEVER revokes another. Signing in on a new device must
 *    not sign existing devices out.
 *  - Every function is non-throwing. A registry outage must degrade session
 *    creation, never break login or logout.
 *  - `session_id` is an opaque non-secret id (JWT jti). The signed JWT is never
 *    stored, so a table leak cannot be replayed as a cookie.
 *
 * NOTE: this coexists with `session-store.ts` (Firestore `sessions`, used by
 * /api/v2/auth/*). Two session registries now exist — see the PR description;
 * they should be consolidated. Names here are disambiguated (`...Session`)
 * so neither module shadows the other.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';

export type DeviceRevokeReason =
  | 'logout'
  | 'revoked_by_user'
  | 'logout_everywhere'
  | 'expired'
  | 'admin';

export interface DeviceSessionRow {
  id: string;
  session_id: string;
  device_label: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

const TABLE = 'user_sessions';

/** Registry disabled (no Supabase env, or table not migrated yet). */
export function isDeviceRegistryAvailable(): boolean {
  return isSupabaseAdminConfigured;
}

/**
 * Resolve the Supabase profile UUID for a Firebase uid.
 * Returns null when the profile row does not exist (e.g. phone-only signup that
 * never completed profile creation) — callers treat that as "skip registry".
 */
export async function resolveProfileId(firebaseUid: string): Promise<string | null> {
  if (!isDeviceRegistryAvailable()) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('firebase_uid', firebaseUid)
      .maybeSingle();
    if (error || !data) return null;
    return (data.id as string) ?? null;
  } catch {
    return null;
  }
}

/** Best-effort human label for the device, derived from the user agent. */
export function deviceLabelFromUserAgent(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  const s = ua.toLowerCase();
  const browser =
    s.includes('edg/') ? 'Edge'
    : s.includes('opr/') || s.includes('opera') ? 'Opera'
    : s.includes('chrome/') ? 'Chrome'
    : s.includes('safari/') && !s.includes('chrome') ? 'Safari'
    : s.includes('firefox/') ? 'Firefox'
    : 'Browser';
  const os =
    s.includes('windows') ? 'Windows'
    : s.includes('iphone') || s.includes('ipad') || s.includes('ios') ? 'iOS'
    : s.includes('android') ? 'Android'
    : s.includes('mac os') || s.includes('macintosh') ? 'macOS'
    : s.includes('linux') ? 'Linux'
    : 'Unknown OS';
  return `${browser} on ${os}`;
}

/** Best-effort client IP from proxy headers. Returns null if not INET-safe. */
export function clientIpFromHeaders(headers: Headers): string | null {
  const fwd = headers.get('x-forwarded-for');
  const ip = (fwd?.split(',')[0]?.trim() || headers.get('x-real-ip') || '').trim();
  // The column is INET; anything non-parseable would abort the insert.
  return /^[\d.:a-fA-F]{3,45}$/.test(ip) ? ip : null;
}

/**
 * Record a newly created session. Never revokes anything.
 * Returns the created row id, or null if unavailable/failed.
 */
export async function recordDeviceSession(input: {
  profileId: string;
  sessionId: string;
  deviceLabel?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<string | null> {
  if (!isDeviceRegistryAvailable()) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .insert({
        profile_id: input.profileId,
        session_id: input.sessionId,
        device_label: input.deviceLabel || 'Unknown device',
        user_agent: input.userAgent ?? null,
        ip_address: input.ipAddress ?? null,
      })
      .select('id')
      .single();
    if (error || !data) return null;
    return (data.id as string) ?? null;
  } catch {
    return null;
  }
}

/** Live sessions for a profile, newest first. */
export async function listDeviceSessions(profileId: string): Promise<DeviceSessionRow[]> {
  if (!isDeviceRegistryAvailable()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('id,session_id,device_label,user_agent,ip_address,created_at,last_seen_at,revoked_at')
      .eq('profile_id', profileId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false });
    if (error || !Array.isArray(data)) return [];
    return data as DeviceSessionRow[];
  } catch {
    return [];
  }
}

/** Revoke exactly one device session. Scoped to the owning profile. */
export async function revokeDeviceSession(
  profileId: string,
  sessionId: string,
  reason: DeviceRevokeReason = 'revoked_by_user',
): Promise<boolean> {
  if (!isDeviceRegistryAvailable()) return false;
  try {
    const { error } = await supabaseAdmin
      .from(TABLE)
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
      .eq('profile_id', profileId)
      .eq('session_id', sessionId)
      .is('revoked_at', null);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Revoke every live device session for a profile. Used ONLY by explicit
 * "log out everywhere" — never on ordinary login or logout.
 */
export async function revokeAllDeviceSessions(
  profileId: string,
  reason: DeviceRevokeReason = 'logout_everywhere',
): Promise<number> {
  if (!isDeviceRegistryAvailable()) return 0;
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
      .eq('profile_id', profileId)
      .is('revoked_at', null)
      .select('id');
    if (error) return 0;
    return Array.isArray(data) ? data.length : 0;
  } catch {
    return 0;
  }
}