import { NextResponse } from 'next/server'
import { adminAuth }     from '@/lib/firebase/admin'
import { getServerUser } from '@/lib/auth/getServerUser'
import { SESSION_COOKIE } from '@/lib/session-jwt'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const user = await getServerUser()
    if (user?.uid) {
      await adminAuth.revokeRefreshTokens(user.uid)
    }
  } catch {
    // Non-fatal — clear cookie regardless
  }

  const res = NextResponse.json({ success: true })
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path:     '/',
    maxAge:   0,
  })
  return res
}
