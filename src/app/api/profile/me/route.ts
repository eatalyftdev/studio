/**
 * GET  /api/profile/me  — fetch the authenticated user's own Firestore profile
 * PATCH /api/profile/me — update select fields of their Firestore profile
 *
 * Auth: __eatalyft_session HTTP-only cookie (HS256 JWT).
 * Runtime: Node.js (uses Firebase Admin SDK).
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getFireDoc, updateFireDoc, resolveProfileCollection } from '@/lib/fire-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Allowed fields a client may PATCH on their own profile. */
const PATCHABLE_FIELDS = new Set([
  'isOnline',
  'availability',
  'location',
  'lastSeen',
  'currentJobId',
  'isOpen',
  'photoUrl',
  'displayName',
  'firstName',
  'lastName',
]);

async function getSession(request?: NextRequest) {
  // 1. Check Bearer token (Mobile Apps)
  if (request) {
    const authHeader = request.headers.get('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      try {
        const { getAdminAuth } = await import('@/lib/firebase-admin');
        const auth = getAdminAuth();
        if (auth) {
          const decoded = await auth.verifyIdToken(token);
          return { uid: decoded.uid, role: (decoded.role as string) || 'customer' };
        }
      } catch {}
    }
  }

  // 2. Check Cookie (Web Panels)
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getSession(request);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  const col = await resolveProfileCollection(db, session.role ?? '', session.uid);

  try {
    const profile = await getFireDoc(db, col, session.uid);
    if (!profile) {
      return NextResponse.json({ error: 'profile_not_found' }, { status: 404 });
    }
    return NextResponse.json({ profile });
  } catch (err: any) {
    console.error('[api/profile/me] GET error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const session = await getSession(request);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  let body: Record<string, any>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const allowed: Record<string, any> = {};
  for (const [k, v] of Object.entries(body)) {
    if (PATCHABLE_FIELDS.has(k)) allowed[k] = v;
  }
  if (Object.keys(allowed).length === 0) {
    return NextResponse.json({ error: 'no_allowed_fields' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  const col = await resolveProfileCollection(db, session.role ?? '', session.uid);

  try {
    await updateFireDoc(db, col, session.uid, allowed);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[api/profile/me] PATCH error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
