/**
 * EataLyft Bus — Supabase mirror for agency writes (server-only).
 *
 * Supabase has been removed. All mirror functions are now no-ops:
 * Firestore remains the live operational store; nothing is mirrored to SQL.
 * Everything is fire-and-forget: a mirror failure never fails the request.
 */
export interface SubAgentMirrorRow {
  firebaseUid: string;
  agencyId: string;
  stationName?: string | null;
  active: boolean;
}

/** No-op: Supabase mirror removed. */
export function mirrorSubAgent(row: SubAgentMirrorRow): void {
  // best-effort by design — now a no-op
}

/** No-op: Supabase activity_logs mirror removed. Firestore `audits` is the primary trail. */
export function logActivity(entry: {
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  agencyId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
}): void {
  // best-effort by design — now a no-op
}
