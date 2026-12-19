/**
 * @fileOverview Per-device session registry (Supabase `user_sessions`).
 *
 * Supabase has been removed. This module degrades gracefully: all operations
 * return null/empty/false so callers (login/logout flows) are never blocked.
 * The Firestore-backed session-store.ts (`sessions` collection) is the
 * authoritative session registry for /api/v2/auth/*.
 *
 * Invariants:
 *  - Recording a session NEVER revokes another.
 *  - Every function is non-throwing.
 */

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

/** Registry disabled (Supabase removed). */
export function isDeviceRegistryAvailable(): boolean {
  return false;
}

/** Resolve the Supabase profile UUID for a Firebase uid. Always null now. */
export async function resolveProfileId(firebaseUid: string): Promise<string | null> {
  return null;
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
  return /^[\d.:a-fA-F]{3,45}$/.test(ip) ? ip : null;
}

/** Record a newly created session. Never revokes anything. Always null now. */
export async function recordDeviceSession(input: {
  profileId: string;
  sessionId: string;
  deviceLabel?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<string | null> {
  return null;
}

/** Live sessions for a profile, newest first. Always empty now. */
export async function listDeviceSessions(profileId: string): Promise<DeviceSessionRow[]> {
  return [];
}

/** Revoke exactly one device session. Always false now. */
export async function revokeDeviceSession(
  profileId: string,
  sessionId: string,
  reason: DeviceRevokeReason = 'revoked_by_user',
): Promise<boolean> {
  return false;
}

/** Revoke every live device session for a profile. Always 0 now. */
export async function revokeAllDeviceSessions(
  profileId: string,
  reason: DeviceRevokeReason = 'logout_everywhere',
): Promise<number> {
  return 0;
}
