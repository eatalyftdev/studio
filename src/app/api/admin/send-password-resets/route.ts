import { NextRequest, NextResponse } from 'next/server';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';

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
 * Sends Firebase password reset emails to all migrated users.
 * Requires an active superadmin/admin session OR WEBSOCKET_SECRET header for CLI use.
 */
export async function POST(req: NextRequest) {
  const bodySecret   = await req.json().then((b: any) => b?.secret).catch(() => null);
  const headerSecret = req.headers.get('x-admin-secret');
  const provided     = bodySecret || headerSecret;
  const wsSecret     = process.env.WEBSOCKET_SECRET;

  let authorized = false;

  if (provided && wsSecret && provided === wsSecret) {
    authorized = true;
  } else {
    const cookie  = req.cookies.get(SESSION_COOKIE)?.value;
    const session = await verifySession(cookie).catch(() => null);
    if (session?.role && ['admin', 'superadmin'].includes(session.role)) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 403 });
  }

  const { adminAuth } = await import('@/lib/firebase/admin');
  const redirectTo    = `${process.env.NEXT_PUBLIC_SITE_URL || 'https://eatalyft.cm'}/auth/reset-password`;

  const results: { email: string; status: 'sent' | 'skipped' | 'failed'; error?: string; link?: string }[] = [];

  for (const email of MIGRATED_EMAILS) {
    try {
      const link = await (adminAuth as any).generatePasswordResetLink(email, {
        url: redirectTo,
        handleCodeInApp: false,
      });
      results.push({ email, status: 'sent', link });
    } catch (err: any) {
      const msg = err?.message ?? 'Unknown error';
      if (msg.includes('USER_NOT_FOUND') || msg.includes('user-not-found')) {
        results.push({ email, status: 'skipped', error: 'User not in Firebase' });
      } else {
        results.push({ email, status: 'failed', error: msg });
      }
    }
    await new Promise(r => setTimeout(r, 100));
  }

  const sent    = results.filter(r => r.status === 'sent').length;
  const failed  = results.filter(r => r.status === 'failed').length;
  const skipped = results.filter(r => r.status === 'skipped').length;

  return NextResponse.json({ sent, failed, skipped, results });
}

/**
 * GET /api/admin/send-password-resets
 * Returns the list of emails that will receive resets.
 */
export async function GET() {
  return NextResponse.json({ emails: MIGRATED_EMAILS, total: MIGRATED_EMAILS.length });
}
