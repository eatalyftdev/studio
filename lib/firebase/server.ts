/**
 * lib/firebase/server.ts — server-side Firebase token verification helper.
 * Node.js runtime only. Never import from client components or edge middleware.
 *
 * Usage in a Route Handler or Server Component:
 *   const user = await verifySession(idToken)
 *   if (!user) return unauthorized()
 */
import { adminAuth } from '@/lib/firebase/admin'
import type { CurrentUser } from '@/types/auth'

/**
 * Verify a Firebase ID token and return a CurrentUser, or null if invalid.
 */
export async function verifySession(token: string): Promise<CurrentUser | null> {
  try {
    const decoded = await adminAuth.verifyIdToken(token)
    return {
      uid:               decoded.uid,
      email:             decoded.email ?? null,
      role:              (decoded.role as string) ?? 'customer',
      mustChangePassword: decoded.must_change_password === true,
    }
  } catch {
    return null
  }
}
