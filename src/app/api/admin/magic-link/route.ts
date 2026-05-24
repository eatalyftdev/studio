import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/magic-link
 * Generates a one-time Supabase magic sign-in link for a given email.
 * Protected by WEBSOCKET_SECRET so only someone with access to Replit Secrets can use it.
 * This is the bootstrap path for superadmin to sign in without a password.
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

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin client not configured.' }, { status: 500 });
    }

    const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL || 'https://eatalyft.cm'}/auth/callback?next=/admin/dashboard`;

    const { data, error } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo },
    });

    if (error || !data?.properties?.action_link) {
      console.error('[magic-link] generateLink error:', error);
      return NextResponse.json({ error: error?.message ?? 'Failed to generate link.' }, { status: 500 });
    }

    return NextResponse.json({ link: data.properties.action_link });
  } catch (err: any) {
    console.error('[magic-link] unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
