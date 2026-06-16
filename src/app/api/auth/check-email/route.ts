import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/check-email
 * Body: { email: string }
 * Returns: { exists: boolean, role?: string }
 *
 * Used by SignupForm to detect duplicate accounts before submission.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = (body?.email ?? '').toString().trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address.' }, { status: 400 });
    }

    try {
      const fbUser = await adminAuth.getUserByEmail(email);
      const role = (fbUser.customClaims?.role as string | undefined) || 'unknown';
      return NextResponse.json({ exists: true, role });
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        return NextResponse.json({ exists: false });
      }
      throw err;
    }
  } catch (err: any) {
    console.error('[check-email] error:', err?.message);
    return NextResponse.json({ error: 'Server error.' }, { status: 500 });
  }
}
