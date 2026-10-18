/**
 * EataLyft Bus — agency scope enforcement (server-only).
 *
 * Every agency endpoint must confirm the caller may act on the requested
 * agencyId. Rules:
 *  - admin / super_admin (custom claims) → all agencies.
 *  - agency owner (uid == agency doc id, or ownerId/managerId == uid) → own agency.
 *  - agency_manager / sub_agent / station staff → the agency on their
 *    users/{uid} or sub_agents/{uid} doc (managedAgencyId / agencyId).
 *
 * Returns the set of agency ids the caller may access ('all' for admins).
 * Callers then filter every Firestore query by that set — never trust a
 * client-supplied agencyId alone.
 */
import { getAuth, getDb } from '@/ai/firebase';

export interface AgencyScope {
  uid: string;
  role: string;
  /** 'all' for platform admins, otherwise the agency ids the caller belongs to. */
  agencyIds: string[] | 'all';
}

export async function resolveAgencyScope(uid: string): Promise<AgencyScope> {
  const db = getDb();
  const auth = getAuth();
  if (!db) return { uid, role: '', agencyIds: [] };

  let role = '';
  try {
    const rec = await auth.getUser(uid);
    role = String((rec.customClaims as { role?: unknown } | undefined)?.role || '');
  } catch {
    role = '';
  }
  if (role === 'admin' || role === 'super_admin' || role === 'superadmin') {
    return { uid, role, agencyIds: 'all' };
  }

  const ids = new Set<string>();

  // Owner-style: agency doc id equals the uid, or owner/manager fields match.
  try {
    const direct = await db.collection('agencies').doc(uid).get();
    if (direct.exists) ids.add(uid);
  } catch { /* non-fatal */ }
  try {
    const [byManager, byOwner] = await Promise.all([
      db.collection('agencies').where('managerId', '==', uid).get(),
      db.collection('agencies').where('ownerId', '==', uid).get(),
    ]);
    byManager.forEach((d) => ids.add(d.id));
    byOwner.forEach((d) => ids.add(d.id));
  } catch { /* non-fatal */ }

  // Staff-style: role docs carry the agency link.
  try {
    const [userSnap, subSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('sub_agents').doc(uid).get(),
    ]);
    const u = userSnap.exists ? (userSnap.data() as Record<string, unknown>) : null;
    const s = subSnap.exists ? (subSnap.data() as Record<string, unknown>) : null;
    for (const v of [u?.managedAgencyId, u?.agencyId, s?.managedAgencyId]) {
      if (typeof v === 'string' && v) ids.add(v);
    }
    if (!role && typeof u?.role === 'string' && u.role) role = u.role;
    if (!role && typeof s?.role === 'string' && s.role) role = s.role;
  } catch { /* non-fatal */ }

  return { uid, role, agencyIds: Array.from(ids) };
}

/** True when the scope covers the requested agency. Admins cover everything. */
export function canAccessAgency(scope: AgencyScope, agencyId: string): boolean {
  if (!agencyId) return false;
  if (scope.agencyIds === 'all') return true;
  return scope.agencyIds.includes(agencyId);
}

/**
 * True only for the agency's manager/owner (or a platform admin). Used for
 * manager-only writes such as the agency logo; sub-agents are excluded.
 */
export async function isAgencyManager(uid: string, agencyId: string): Promise<boolean> {
  const db = getDb();
  if (!db || !uid || !agencyId) return false;
  if (agencyId === uid) return true;
  try {
    const snap = await db.collection('agencies').doc(agencyId).get();
    if (!snap.exists) return false;
    const a = snap.data() as Record<string, unknown>;
    return a.managerId === uid || a.ownerId === uid;
  } catch {
    return false;
  }
}
