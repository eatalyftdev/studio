/**
 * /auth/confirm — Supabase email OTP confirmation.
 * Supabase Auth has been replaced by Firebase Auth.
 * This route now redirects to the appropriate login page.
 */
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { origin } = new URL(request.url)
  return NextResponse.redirect(`${origin}/admin/login?info=use-firebase-auth`)
}
