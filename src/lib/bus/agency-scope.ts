/**
 * EataLyft Bus — server-side agency and branch scope enforcement.
 *
 * agency_memberships/{uid} is the canonical staff membership record.
 * Legacy users/{uid} and sub_agents/{uid} are read only as a migration
 * fallback; new authorization decisions must prefer the canonical record.
 */
import { getAuth, getDb } from '@/ai/firebase';

export interface AgencyMembershipScope {
  agencyId: string;
  role: 'agency_owner' | 'branch_manager' | 'terminal_agent' | string;
  branchId: string | null;
  terminalIds: string[];
  status: string;
}

export interface AgencyScope {
  uid: string;
  role: string;
  agencyIds: string[] | 'all';
  memberships: AgencyMembershipScope[];
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.trim()))]
    : [];
}

export async function resolveAgencyScope(uid: string): Promise<AgencyScope> {
  const db = getDb();
  const auth = getAuth();
  if (!db || !auth || !uid) return { uid, role: '', agencyIds: [], memberships: [] };

  let role = '';
  try {
    const rec = await auth.getUser(uid);
    role = String((rec.customClaims as { role?: unknown } | undefined)?.role || '');
  } catch {
    return { uid, role: '', agencyIds: [], memberships: [] };
  }

  if (['admin', 'super_admin', 'superadmin'].includes(role)) {
    return { uid, role, agencyIds: 'all', memberships: [] };
  }

  const memberships: AgencyMembershipScope[] = [];
  try {
    const membershipSnap = await db.collection('agency_memberships').doc(uid).get();
    if (membershipSnap.exists) {
      const m = membershipSnap.data() as Record<string, unknown>;
      const agencyId = stringValue(m.agencyId);
      const status = stringValue(m.status) ?? 'active';
      if (agencyId && status === 'active') {
        memberships.push({
          agencyId,
          role: stringValue(m.role) ?? 'terminal_agent',
          branchId: stringValue(m.branchId),
          terminalIds: stringArray(m.terminalIds),
          status,
        });
      }
    }
  } catch {
    // Continue with read-only legacy fallback during migration.
  }

  const ids = new Set(memberships.map((m) => m.agencyId));

  // Agency owners and legacy agency managers remain supported.
  try {
    const direct = await db.collection('agencies').doc(uid).get();
    if (direct.exists) ids.add(uid);
    const [byManager, byOwner] = await Promise.all([
      db.collection('agencies').where('managerId', '==', uid).get(),
      db.collection('agencies').where('ownerId', '==', uid).get(),
    ]);
    byManager.forEach((d) => ids.add(d.id));
    byOwner.forEach((d) => ids.add(d.id));
  } catch {
    // Non-fatal; membership scope remains available.
  }

  // Legacy staff fallback is read-only and must not override an active
  // canonical membership.
  if (memberships.length === 0) {
    try {
      const [userSnap, subSnap] = await Promise.all([
        db.collection('users').doc(uid).get(),
        db.collection('sub_agents').doc(uid).get(),
      ]);
      const u = userSnap.exists ? (userSnap.data() as Record<string, unknown>) : null;
      const s = subSnap.exists ? (subSnap.data() as Record<string, unknown>) : null;
      for (const value of [u?.managedAgencyId, u?.agencyId, s?.managedAgencyId]) {
        const id = stringValue(value);
        if (id) ids.add(id);
      }
      if (!role && typeof u?.role === 'string') role = u.role;
      if (!role && typeof s?.role === 'string') role = s.role;
    } catch {
      // No legacy scope.
    }
  }

  return { uid, role, agencyIds: [...ids], memberships };
}

export function canAccessAgency(scope: AgencyScope, agencyId: string): boolean {
  if (!agencyId) return false;
  return scope.agencyIds === 'all' || scope.agencyIds.includes(agencyId);
}

export function getAgencyMembership(
  scope: AgencyScope,
  agencyId: string,
): AgencyMembershipScope | null {
  return scope.memberships.find((m) => m.agencyId === agencyId && m.status === 'active') ?? null;
}

/** True for agency owner/legacy agency manager or platform admin only. */
export async function isAgencyManager(uid: string, agencyId: string): Promise<boolean> {
  const db = getDb();
  const auth = getAuth();
  if (!db || !auth || !uid || !agencyId) return false;
  try {
    const caller = await auth.getUser(uid);
    const role = String((caller.customClaims as { role?: unknown } | undefined)?.role || '');
    if (['admin', 'super_admin', 'superadmin'].includes(role)) return true;
  } catch {
    return false;
  }
  if (agencyId === uid) return true;
  try {
    const snap = await db.collection('agencies').doc(agencyId).get();
    if (!snap.exists) return false;
    const agency = snap.data() as Record<string, unknown>;
    return agency.ownerId === uid || agency.managerId === uid;
  } catch {
    return false;
  }
}
