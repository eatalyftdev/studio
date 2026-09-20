/**
 * Admin sessions & devices (Phase 3).
 *
 *   GET  /api/admin/security/sessions?limit=100 — latest Firebase users with
 *         sign-in metadata (uid, email, disabled, lastSignIn, created).
 *   POST /api/admin/security/sessions — { uid } revokes all refresh tokens
 *         (signs the user out everywhere) + audit trail.
 *
 * Auth: `users` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 500);
  const page = await adminAuth.listUsers(limit);
  return NextResponse.json({
    users: page.users.map((u) => ({
      id: u.uid,
      email: u.email ?? null,
      displayName: u.displayName ?? null,
      disabled: u.disabled,
      lastSignIn: u.metadata.lastSignInTime ?? null,
      created: u.metadata.creationTime ?? null,
      providers: u.providerData.map((p) => p.providerId),
    })),
    hasMore: page.pageToken != null,
  });
}, 'users');

const RevokeBody = z.object({ uid: z.string().min(1).max(128) });

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = RevokeBody.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  await adminAuth.revokeRefreshTokens(parsed.data.uid);
  try {
    const db = getAdminFirestore();
    if (db) {
      await db.collection('audit_logs').add({
        action: 'sessions:revoke',
        actor_id: auth.uid,
        target_id: parsed.data.uid,
        target_type: 'user',
        details: {},
        created_at: new Date(),
      });
    }
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'users');
