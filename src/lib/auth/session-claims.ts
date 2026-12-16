import { canonicalRole, isStaffRole } from './role-canonical';

export interface SessionRecordSnapshot {
  valid: boolean;
  uid?: string;
  role?: string;
}

export interface SessionIdentity {
  uid: string;
  role: string;
}

/**
 * The signed session JWT is authoritative. Firestore session records are an
 * optional revocation/consistency layer, so absent uid/role fields must not
 * invalidate an otherwise verified token. Explicit revocation or a populated
 * mismatching identity must still fail closed.
 */
export function isSessionRecordValid(
  session: SessionRecordSnapshot | null | undefined,
  identity: SessionIdentity,
): boolean {
  if (!session || session.valid === false) return false;
  if (session.uid && session.uid !== identity.uid) return false;
  if (session.role && canonicalRole(session.role) !== canonicalRole(identity.role)) return false;
  return true;
}

export interface SessionRoleInput {
  claimRole?: string | null;
  adminRole?: string | null;
  requestedRole?: string | null;
  isBootstrapAdmin?: boolean;
}

/**
 * Resolve a session role without allowing a client-supplied requestedRole to
 * grant staff access. Staff access must come from a trusted Firebase custom
 * claim, an existing Firestore admins/{uid} role, or the explicit bootstrap.
 */
export function resolveSessionRole(input: SessionRoleInput): string {
  if (input.isBootstrapAdmin) return 'superadmin';

  const storedAdminRole = canonicalRole(input.adminRole);
  if (isStaffRole(storedAdminRole)) return storedAdminRole;

  const claimRole = canonicalRole(input.claimRole);
  if (isStaffRole(claimRole)) return claimRole;
  if (claimRole) return claimRole;

  const requestedRole = canonicalRole(input.requestedRole);
  return isStaffRole(requestedRole) ? 'customer' : requestedRole || 'customer';
}
