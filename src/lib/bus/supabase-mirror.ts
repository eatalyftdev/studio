/**
 * EataLyft Bus — Supabase mirror for agency writes (server-only).
 *
 * Firestore remains the live operational store for bus tickets/agents;
 * these helpers mirror the structural rows (sub_agents, memberships) into
 * the canonical Supabase model so RLS scoping + SQL reporting work.
 * Everything is fire-and-forget: a mirror failure never fails the request.
 *
 * Firebase UID → Supabase profile resolution goes through
 * profiles.firebase_uid (see Phase 3 migration).
 */
export interface SubAgentMirrorRow {
  firebaseUid: string;
  agencyId: string;
  stationName?: string | null;
  active: boolean;
}

async function profileIdFor(firebaseUid: string): Promise<string | null> {
  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return null;
  const { data } = await sb
    .from('profiles')
    .select('id')
    .eq('firebase_uid', firebaseUid)
    .maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

async function orgIdForAgency(agencyId: string): Promise<string | null> {
  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return null;
  const { data } = await sb
    .from('organizations')
    .select('id')
    .eq('source_table', 'agencies')
    .eq('source_id', agencyId)
    .maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

/** Upsert the canonical sub_agents row + org membership for a seller. */
export function mirrorSubAgent(row: SubAgentMirrorRow): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      const profileId = await profileIdFor(row.firebaseUid);
      if (!profileId) return; // No linked profile yet — reviewer sees the gap, nothing breaks.
      await sb.from('sub_agents').upsert(
        {
          profile_id: profileId,
          agency_id: row.agencyId,
          is_active: row.active,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'agency_id,profile_id' }
      );
      const orgId = await orgIdForAgency(row.agencyId);
      if (orgId) {
        await sb.from('memberships').upsert(
          { organization_id: orgId, profile_id: profileId, role: 'sub_agent' },
          { onConflict: 'organization_id,profile_id' }
        );
      }
    } catch {
      // Mirror is best-effort by design.
    }
  })();
}

/** Append one row to the immutable Supabase activity log (best-effort). */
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
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      await sb.from('activity_logs').insert({
        actor_id: entry.actorId,
        actor_role: entry.actorRole,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        agency_id: entry.agencyId ?? null,
        before: entry.before ?? null,
        after: entry.after ?? null,
        ip: entry.ip ?? null,
      });
    } catch {
      // Firestore `audits` remains the primary trail.
    }
  })();
}
