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
import { getFireDoc, updateFireDoc, ROLE_COLLECTION } from '@/lib/fire-data';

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

async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  const col = ROLE_COLLECTION[session.role ?? ''] ?? 'users';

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
  const session = await getSession();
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

  const col = ROLE_COLLECTION[session.role ?? ''] ?? 'users';

  try {
    await updateFireDoc(db, col, session.uid, allowed);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[api/profile/me] PATCH error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
