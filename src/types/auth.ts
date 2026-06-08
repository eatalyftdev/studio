/**
 * Shared auth types for Firebase-based authentication.
 * Server-side: use DecodedIdToken from firebase-admin/auth.
 * Client-side: use FirebaseUser (firebase/auth User) + custom claims below.
 */

/** Custom claims set on Firebase users via adminAuth.setCustomUserClaims(). */
export interface FirebaseCustomClaims {
  role: string
  status?: string
  must_change_password?: boolean
}

/**
 * CurrentUser — returned by getServerUser() in server components / API routes.
 * Mirrors the HS256 session JWT payload (uid, email, role, mustChangePassword).
 */
export type CurrentUser = {
  uid:               string
  email:             string | null
  role:              string
  mustChangePassword: boolean
}

/**
 * AppRole — all roles recognised by the platform.
 * Matches the ROLE_DASHBOARD / ROLE_LOGIN maps in src/lib/auth/roles.ts.
 */
export type AppRole =
  | 'superadmin'
  | 'admin'
  | 'dispatch'
  | 'accountant'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'influencer'
  | 'creator'
  | 'handyman'
  | 'nanny'
  | 'maid'
  | 'hotel'
  | 'agency_owner'
  | 'sub_agent'
  | 'customer'

export const ADMIN_ROLES: AppRole[] = ['superadmin', 'admin', 'dispatch', 'accountant']

export function isAdminRole(role: string | null): boolean {
  return ADMIN_ROLES.includes(role as AppRole)
}
