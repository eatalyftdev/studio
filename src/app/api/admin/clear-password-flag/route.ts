import { NextRequest, NextResponse } from 'next/server';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const cookie  = req.cookies.get(SESSION_COOKIE)?.value;
    const session = await verifySession(cookie);

    if (!session?.uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { adminAuth } = await import('@/lib/firebase/admin');
    const existing = (await adminAuth.getUser(session.uid)).customClaims ?? {};
    await adminAuth.setCustomUserClaims(session.uid, {
      ...existing,
      must_change_password: false,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? 'Unknown error' }, { status: 500 });
  }
}
