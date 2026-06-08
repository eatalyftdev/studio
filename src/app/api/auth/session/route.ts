/**
 * POST  /api/auth/session  — exchange Firebase ID token for HS256 session cookie
 * DELETE /api/auth/session  — clear session cookie (logout)
 *
 * Flow:
 *   1. Client signs in with Firebase Auth → gets short-lived ID token
 *   2. POST here with idToken → verify with Firebase Admin → mint HS256 JWT
 *   3. HS256 JWT set as HTTP-only cookie (__eatalyft_session)
 *   4. Middleware reads + verifies cookie using jose (edge-compatible, no DB)
 */
import { adminAuth } from '@/lib/firebase/admin'
import {
  signSession,
  buildCookieAttributes,
  isSessionConfigured,
} from '@/lib/session-jwt'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSessionConfigured()) {
    return NextResponse.json(
      { error: 'server_misconfigured', detail: 'SESSION_JWT_SECRET missing or too short' },
      { status: 503 }
    )
  }

  let body: { idToken?: string; rememberMe?: boolean; fcmToken?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { idToken, rememberMe = false, fcmToken } = body

  if (!idToken || typeof idToken !== 'string') {
    return NextResponse.json({ error: 'missing_id_token' }, { status: 400 })
  }

  let uid: string
  let email: string | null
  let name: string | null
  let role: string
  let mustChangePassword: boolean

  try {
    const decoded = await adminAuth.verifyIdToken(idToken)
    uid   = decoded.uid
    email = decoded.email ?? null
    name  = (decoded.name as string | undefined) ?? null
    role  = (decoded.role as string | undefined) ?? 'customer'
    mustChangePassword = decoded.must_change_password === true
  } catch (err: any) {
    console.error('[/api/auth/session] verifyIdToken failed:', err?.message)
    return NextResponse.json(
      { error: 'invalid_id_token', detail: err?.message },
      { status: 401 }
    )
  }

  // Persist FCM token in Firebase custom claims for push notifications
  if (fcmToken && typeof fcmToken === 'string') {
    try {
      const existing = (await adminAuth.getUser(uid)).customClaims ?? {}
      await adminAuth.setCustomUserClaims(uid, { ...existing, role, fcmToken })
    } catch {
      // Non-fatal — FCM claim failure doesn't block session
    }
  }

  const jwt    = await signSession({ uid, role, email, rememberMe, mustChangePassword })
  const cookie = buildCookieAttributes({ rememberMe })

  const response = NextResponse.json({
    success: true,
    ok: true,
    role,
    uid,
    name,
    mustChangePassword,
  })

  response.cookies.set({ ...cookie.options, name: cookie.name, value: jwt })
  return response
}

export async function DELETE(): Promise<NextResponse> {
  const cookie = buildCookieAttributes({ clearing: true })
  const response = NextResponse.json({ ok: true })
  response.cookies.set({ ...cookie.options, name: cookie.name, value: '' })
  return response
}
