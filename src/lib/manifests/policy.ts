/**
 * Manifest authorization — server-side policy.
 *
 * Canonical agency_memberships/{uid} records take precedence. Legacy
 * sub_agents/users records remain a read-only compatibility fallback while
 * existing staff are migrated. Trip branch/terminal restrictions fail closed.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { ManifestBuild } from './grouping';

export const SUBAGENT_SEES_OWN_AMOUNTS_ONLY = true;

export type ManifestRole = 'manager' | 'branch_manager' | 'subagent' | 'terminal_agent' | 'admin' | 'none';

export interface ManifestAuth {
  role: ManifestRole;
  agencyId: string;
  subagentId: string | null;
  station: string | null;
  stationId?: string | null;
  branchId?: string | null;
  terminalIds?: string[];
}

export interface ManifestTripScope {
  stationId?: string | null;
  stationName?: string | null;
  branchId?: string | null;
  terminalId?: string | null;
}

function allowedByMembership(
  membership: Record<string, unknown>,
  tripScope?: ManifestTripScope,
): boolean {
  if (!tripScope) return true;
  const role = String(membership.role ?? '');
  const branchId = typeof membership.branchId === 'string' ? membership.branchId : null;
  const terminalIds = Array.isArray(membership.terminalIds)
    ? membership.terminalIds.filter((v): v is string => typeof v === 'string')
    : [];

  if (role === 'agency_owner') return true;
  if (role === 'branch_manager') {
    return !!branchId && !!tripScope.branchId && branchId === tripScope.branchId;
  }
  if (role === 'terminal_agent') {
    return terminalIds.length > 0 && !!tripScope.terminalId && terminalIds.includes(tripScope.terminalId);
  }
  return false;
}

function legacyStationAllowed(
  userStationId: string | null | undefined,
  userStationName: string | null | undefined,
  tripScope?: ManifestTripScope,
): boolean {
  if (!tripScope) return true;
  if (tripScope.stationId) return !!userStationId && userStationId === tripScope.stationId;
  if (tripScope.stationName) {
    return !!userStationName &&
      userStationName.trim().toLowerCase() === tripScope.stationName.trim().toLowerCase();
  }
  return false;
}

export async function authorizeManifestAccess(
  uid: string,
  agencyId: string,
  tripScope?: ManifestTripScope,
): Promise<ManifestAuth> {
  const db = getAdminFirestore();
  if (!db) throw new Error('MANIFEST_DB_OFFLINE');

  const adminSnap = await db.collection('admins').doc(uid).get().catch(() => null);
  if (adminSnap?.exists) {
    return { role: 'admin', agencyId, subagentId: null, station: null, stationId: null };
  }

  const agencySnap = await db.collection('agencies').doc(agencyId).get();
  if (!agencySnap.exists) {
    return { role: 'none', agencyId, subagentId: null, station: null, stationId: null };
  }
  const agency = agencySnap.data() as Record<string, unknown>;

  if (uid === agencyId || agency.ownerId === uid || agency.managerId === uid) {
    return { role: 'manager', agencyId, subagentId: null, station: null, stationId: null };
  }

  // Canonical membership is authoritative whenever present.
  const membershipSnap = await db.collection('agency_memberships').doc(uid).get().catch(() => null);
  if (membershipSnap?.exists) {
    const membership = membershipSnap.data() as Record<string, unknown>;
    if (membership.agencyId !== agencyId || (membership.status ?? 'active') !== 'active') {
      return { role: 'none', agencyId, subagentId: null, station: null, stationId: null };
    }
    if (!allowedByMembership(membership, tripScope)) {
      return {
        role: 'none', agencyId, subagentId: null, station: null, stationId: null,
        branchId: typeof membership.branchId === 'string' ? membership.branchId : null,
        terminalIds: Array.isArray(membership.terminalIds) ? membership.terminalIds as string[] : [],
      };
    }
    const role = String(membership.role ?? '');
    if (role === 'agency_owner') {
      return { role: 'manager', agencyId, subagentId: null, station: null, stationId: null };
    }
    if (role === 'branch_manager') {
      return {
        role: 'branch_manager', agencyId, subagentId: null, station: null, stationId: null,
        branchId: String(membership.branchId),
      };
    }
    if (role === 'terminal_agent') {
      return {
        role: 'terminal_agent', agencyId, subagentId: uid, station: null, stationId: null,
        branchId: typeof membership.branchId === 'string' ? membership.branchId : null,
        terminalIds: Array.isArray(membership.terminalIds) ? membership.terminalIds as string[] : [],
      };
    }
    return { role: 'none', agencyId, subagentId: null, station: null, stationId: null };
  }

  // Legacy records are accepted only when no canonical membership exists.
  const [subSnap, userSnap] = await Promise.all([
    db.collection('sub_agents').doc(uid).get().catch(() => null),
    db.collection('users').doc(uid).get().catch(() => null),
  ]);
  const subData = subSnap?.exists ? subSnap.data() : null;
  const userData = userSnap?.exists ? userSnap.data() : null;
  const record = subData?.managedAgencyId === agencyId
    ? subData
    : (userData?.managedAgencyId === agencyId &&
      (userData?.role === 'sub_agent' || userData?.role === 'agency_manager'))
      ? userData
      : null;

  if (!record) return { role: 'none', agencyId, subagentId: null, station: null, stationId: null };
  if (record.role === 'agency_manager') {
    return { role: 'manager', agencyId, subagentId: null, station: null, stationId: null };
  }

  const stationId = record.stationId ? String(record.stationId) : (userData?.stationId ? String(userData.stationId) : null);
  const stationName = record.stationName ? String(record.stationName) : (userData?.stationName ? String(userData.stationName) : null);
  if (!legacyStationAllowed(stationId, stationName, tripScope)) {
    return { role: 'none', agencyId, subagentId: null, station: stationName, stationId };
  }
  return { role: 'subagent', agencyId, subagentId: uid, station: stationName, stationId };
}

export function scopeManifestForRole(build: ManifestBuild, auth: ManifestAuth): ManifestBuild {
  if (
    auth.role === 'manager' ||
    auth.role === 'branch_manager' ||
    auth.role === 'admin' ||
    !SUBAGENT_SEES_OWN_AMOUNTS_ONLY
  ) return build;

  const mine = (r: { soldByUserId: string | null }) => !!auth.subagentId && r.soldByUserId === auth.subagentId;
  const groups = build.groups.map((g) => ({
    ...g,
    tickets: g.tickets.map((r) => (mine(r) ? r : { ...r, amountXaf: 0, method: '—', phone: r.phone })),
    subtotal: g.tickets.reduce((n, r) => n + (mine(r) ? r.amountXaf : 0), 0),
  }));
  const own = build.groups.flatMap((g) => g.tickets).filter(mine);
  const perAgent = new Map<string, number>();
  const perMethod = new Map<string, number>();
  let grand = 0;
  for (const r of own) {
    perAgent.set(r.soldByName, (perAgent.get(r.soldByName) ?? 0) + r.amountXaf);
    perMethod.set(r.method, (perMethod.get(r.method) ?? 0) + r.amountXaf);
    grand += r.amountXaf;
  }
  return {
    ...build,
    groups,
    totals: {
      perAgent: [...perAgent.entries()].map(([name, total]) => ({ name, total })),
      perMethod: [...perMethod.entries()].map(([method, total]) => ({ method, total })),
      grand,
    },
  };
}
