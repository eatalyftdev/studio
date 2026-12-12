import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const ip = getClientIp(req);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/check-email', 25, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  try {
    const body = await req.json();
    const email = (body?.email ?? '').toString().trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address.' }, { status: 400 });
    }

    try {
      const fbUser = await adminAuth.getUserByEmail(email);
      const role = (fbUser.customClaims?.role as string | undefined) || 'customer';
      return NextResponse.json({
        exists: true,
        emailVerified: Boolean(fbUser.emailVerified),
        role,
      });
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        return NextResponse.json({ exists: false, emailVerified: false });
      }
      throw err;
    }
  } catch (err: any) {
    console.error('[check-email] error:', err?.message);
    return NextResponse.json({ error: 'Server error.' }, { status: 500 });
  }
}