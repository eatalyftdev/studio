import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const cookie = req.cookies.get(SESSION_COOKIE)?.value
    const session = await verifySession(cookie)

    if (!session) {
      return NextResponse.json({ user: null }, { status: 200 })
    }

    return NextResponse.json({
      user: {
        uid:      session.uid,
        email:    session.email ?? null,
        name:     (session as any).name ?? null,
        role:     session.role,
        mustChangePassword: session.mustChangePassword === true,
        fcmToken: (session as any).fcmToken ?? null,
      },
    })
  } catch {
    return NextResponse.json({ user: null }, { status: 200 })
  }
}
