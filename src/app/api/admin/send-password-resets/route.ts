import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIGRATED_EMAILS = [
  'garden@eatalyft.cm',
  'njeiforbi@eatalyft.cm',
  'nation@eatalyft.cm',
  'vivi@eatalyft.cm',
  'rose@eatalyft.cm',
  'eatalyftcmr@gmail.com',
  'hotel@eatalyft.cm',
  'admin@eatalyft.cm',
  'eatalyft.dev@gmail.com',
  'ndangawilton21@gmail.com',
  'rawlingsmandela1@gmail.com',
  'ndangamarina08@gmail.com',
  'dakid2de@gmail.com',
  'frufarad88@gmail.com',
  'adumohammed2002@gmail.com',
  'shalomndumbi247@gmail.com',
  'ngwaboy88@gmail.com',
  'ndumbipraises25@gmail.com',
  'nkwatewaltersnchinda@gmail.com',
  'superadmin@eatalyft.com',
];

/**
 * POST /api/admin/send-password-resets
 * Sends password reset emails to all migrated Supabase users.
 * Requires an active superadmin/admin session OR WEBSOCKET_SECRET header for CLI use.
 */
export async function POST(req: NextRequest) {
  const bodySecret = await req.json().then((b: any) => b?.secret).catch(() => null);
  const headerSecret = req.headers.get('x-admin-secret');
  const provided = bodySecret || headerSecret;
  const wsSecret = process.env.WEBSOCKET_SECRET;

  let authorized = false;

  if (provided && wsSecret && provided === wsSecret) {
    authorized = true;
  } else {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        if (profile && ['admin', 'superadmin'].includes((profile as any).role)) {
          authorized = true;
        }
      }
    } catch {}
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 403 });
  }

  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase admin client not configured.' }, { status: 500 });
  }

  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL || 'https://eatalyft.cm'}/auth/reset-password`;

  const results: { email: string; status: 'sent' | 'failed'; error?: string }[] = [];

  for (const email of MIGRATED_EMAILS) {
    try {
      const { error } = await admin.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        results.push({ email, status: 'failed', error: error.message });
      } else {
        results.push({ email, status: 'sent' });
      }
    } catch (err: any) {
      results.push({ email, status: 'failed', error: err.message });
    }
    await new Promise(r => setTimeout(r, 350));
  }

  const sent   = results.filter(r => r.status === 'sent').length;
  const failed = results.filter(r => r.status === 'failed').length;

  return NextResponse.json({ sent, failed, results });
}

/**
 * GET /api/admin/send-password-resets
 * Returns the list of emails that will receive resets.
 */
export async function GET() {
  return NextResponse.json({ emails: MIGRATED_EMAILS, total: MIGRATED_EMAILS.length });
}
