import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/magic-link
 * Generates a Firebase email sign-in link for superadmin bootstrap.
 * Protected by WEBSOCKET_SECRET so only someone with access to Replit Secrets can use it.
 *
 * Auth is Firebase only — Supabase is not used for authentication.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { secret, email } = body ?? {};

    const expected = process.env.WEBSOCKET_SECRET;
    if (!expected || secret !== expected) {
      return NextResponse.json({ error: 'Invalid secret.' }, { status: 403 });
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email required.' }, { status: 400 });
    }

    const adminAuth = getAdminAuth();
    if (!adminAuth) {
      return NextResponse.json(
        { error: 'Firebase Admin Auth not configured — set FIREBASE_SERVICE_ACCOUNT_KEY.' },
        { status: 500 },
      );
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://eatalyft.cm';

    const link = await adminAuth.generateSignInWithEmailLink(email, {
      url:             `${siteUrl}/admin/dashboard`,
      handleCodeInApp: true,
    });

    return NextResponse.json({ link });
  } catch (err: any) {
    console.error('[magic-link] unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
