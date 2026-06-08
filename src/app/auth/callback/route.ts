import { NextResponse, type NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * /auth/callback is a Supabase OAuth endpoint — no longer used.
 * Redirect to /login. Firebase handles all auth now.
 */
export async function GET(request: NextRequest) {
  const { origin } = new URL(request.url)
  return NextResponse.redirect(`${origin}/login`)
}
