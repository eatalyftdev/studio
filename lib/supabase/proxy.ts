// Auth session refresh is handled by Firebase + /api/auth/session.
// This file is kept as a stub for backward compatibility.
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  return NextResponse.next({ request })
}
