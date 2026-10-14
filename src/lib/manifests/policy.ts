/**
 * Manifest authorization — single policy (C2), server-side only.
 *
 * Membership and role are ALWAYS read from the database here, never from
 * client-sent ids or roles. Sub-agent amount visibility is one config value
 * (see ARCHITECTURE.md §37).
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { ManifestBuild } from './grouping';

/** Sub-agents see amounts/methods ONLY for tickets they sold. */
export const SUBAGENT_SEES_OWN_AMOUNTS_ONLY = true;

export type ManifestRole = 'manager' | 'subagent' | 'admin' | 'none';

export interface ManifestAuth {
  role: ManifestRole;
  agencyId: string;
  subagentId: string | null;
  station: string | null;
}

/** Resolve the caller's role for an agency from Firestore (server truth). */
export async function authorizeManifestAccess(uid: string, agencyId: string): Promise<ManifestAuth> {
  const db = getAdminFirestore();
  if (!db) throw new Error('MANIFEST_DB_OFFLINE');

  // Platform admin (admins collection).
  try {
    const adminSnap = await db.collection('admins').doc(uid).get();
    if (adminSnap.exists) {
      return { role: 'admin', agencyId, subagentId: null, station: null };
    }
  } catch { /* fall through */ }

  // Agency manager: uid owns the agency doc or is its managerId.
  try {
    const agencySnap = await db.collection('agencies').doc(agencyId).get();
    if (agencySnap.exists) {
      const a = agencySnap.data()!;
      if (uid === agencyId || a.managerId === uid) {
        return { role: 'manager', agencyId, subagentId: null, station: null };
      }
    }
  } catch { /* fall through */ }

  // Sub-agent of this agency.
  try {
    const subSnap = await db.collection('sub_agents').doc(uid).get();
    if (subSnap.exists && subSnap.data()?.managedAgencyId === agencyId) {
      return { role: 'subagent', agencyId, subagentId: uid, station: subSnap.data()?.stationName ?? null };
    }
  } catch { /* fall through */ }

  return { role: 'none', agencyId, subagentId: null, station: null };
}

/**
 * Scope a built manifest to a role. Managers/admins see everything.
 * Sub-agents see the full passenger list (boarding) but amounts and payment
 * methods only for their own sales; totals are restricted to their own sales
 * when SUBAGENT_SEES_OWN_AMOUNTS_ONLY is on.
 */
export function scopeManifestForRole(build: ManifestBuild, auth: ManifestAuth): ManifestBuild {
  if (auth.role === 'manager' || auth.role === 'admin' || !SUBAGENT_SEES_OWN_AMOUNTS_ONLY) {
    return build;
  }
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
