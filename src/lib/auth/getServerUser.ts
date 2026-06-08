/**
 * Read the current user from the Firebase-backed session cookie.
 * Works in Server Components, Route Handlers, and Server Actions.
 * Edge-compatible (uses jose for JWT verification).
 */
import { cookies } from 'next/headers'
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt'

export type ServerUser = {
  uid:               string
  email:             string | null
  name:              string | null
  role:              string
  fcmToken:          string | null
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
      name:              (session as any).name ?? null,
      role:              session.role,
      fcmToken:          (session as any).fcmToken ?? null,
      mustChangePassword: session.mustChangePassword ?? false,
    }
  } catch {
    return null
  }
}
