/**
 * Thin façade over src/lib/firebase-admin.ts.
 * Exposes a named `adminAuth` object so callers can write
 *   `adminAuth.verifyIdToken(token)`
 * without needing to call getAdminAuth() and null-check everywhere.
 *
 * Node.js runtime only — never import from middleware or edge handlers.
 */
import { getAdminAuth, isAdminConfigured } from '@/lib/firebase-admin'

export { isAdminConfigured }

function requireAuth() {
  const auth = getAdminAuth()
  if (!auth) throw new Error('[Firebase Admin] Not initialized — check FIREBASE_* env vars.')
  return auth
}

export const adminAuth = {
  verifyIdToken(token: string, checkRevoked = false) {
    return requireAuth().verifyIdToken(token, checkRevoked)
  },
  setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
    return requireAuth().setCustomUserClaims(uid, claims)
  },
  getUserByEmail(email: string) {
    return requireAuth().getUserByEmail(email)
  },
  getUser(uid: string) {
    return requireAuth().getUser(uid)
  },
}
