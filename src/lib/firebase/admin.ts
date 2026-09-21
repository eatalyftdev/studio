/**
 * Firebase Admin Auth facade.
 * Node.js runtime only — never import from middleware or edge handlers.
 * Middleware uses jose (edge-compatible HS256) to verify the session cookie.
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
  createUser(props: {
    email?: string
    password?: string
    displayName?: string
    phoneNumber?: string
    disabled?: boolean
  }) {
    return requireAuth().createUser(props)
  },
  createCustomToken(uid: string, extraClaims?: Record<string, unknown>) {
    return requireAuth().createCustomToken(uid, extraClaims)
  },
  updateUser(uid: string, props: Record<string, unknown>) {
    return requireAuth().updateUser(uid, props)
  },
  deleteUser(uid: string) {
    return requireAuth().deleteUser(uid)
  },
  listUsers(maxResults?: number) {
    return requireAuth().listUsers(maxResults)
  },
  generatePasswordResetLink(email: string) {
    return requireAuth().generatePasswordResetLink(email)
  },
  createSessionCookie(idToken: string, options: { expiresIn: number }) {
    return requireAuth().createSessionCookie(idToken, options)
  },
  verifySessionCookie(cookie: string, checkRevoked = false) {
    return requireAuth().verifySessionCookie(cookie, checkRevoked)
  },
  revokeRefreshTokens(uid: string) {
    return requireAuth().revokeRefreshTokens(uid)
  },
}
