/**
 * Read the current user from the Firebase-issued session cookie.
 * Works in Server Components, Route Handlers, and Server Actions.
 * Edge-compatible (uses jose for JWT verification).
 */
import { cookies } from 'next/headers'
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt'

export type ServerUser = {
  uid:               string
  email:             string | null
  role:              string
  mustChangePassword: boolean
}

export async function getServerUser(): Promise<ServerUser | null> {
  try {
    const cookieStore   = await cookies()
    const sessionCookie = cookieStore.get(SESSION_COOKIE)?.value
    const session       = await verifySession(sessionCookie)

    if (!session) return null

    return {
      uid:               session.uid,
      email:             session.email ?? null,
      role:              session.role,
      mustChangePassword: session.mustChangePassword ?? false,
    }
  } catch {
    return null
  }
}
