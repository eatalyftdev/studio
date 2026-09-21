/**
 * POST   /api/notifications/tokens { platform, token, app } — register device token
 * DELETE /api/notifications/tokens { token } — revoke (logout/deletion path)
 *
 * Raw tokens live server-side only (rules deny all client reads; admin sees counts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { handleCors, withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PostSchema = z.object({
  platform: z.enum(['ios', 'android', 'web']),
  kind: z.enum(['expo', 'fcm', 'webpush']).default('expo'),
  token: z.string().min(10).max(4096),
  app: z.string().min(1).max(64),
});

const DeleteSchema = z.object({ token: z.string().min(10).max(4096) });

function tokenId(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PostSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const b = parsed.data;
  await db.collection(NOTIFY_COLLECTIONS.TOKENS).doc(tokenId(b.token)).set(
    {
      userId: decoded.uid, platform: b.platform, kind: b.kind,
      token: b.token, app: b.app, revoked: false,
      lastSeen: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return NextResponse.json({ ok: true });
});

export const DELETE = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = DeleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const ref = db.collection(NOTIFY_COLLECTIONS.TOKENS).doc(tokenId(parsed.data.token));
  const snap = await ref.get();
  // Only the owner may revoke (no enumeration: same response either way).
  if (snap.exists && (snap.data()?.userId as string) === decoded.uid) {
    await ref.update({ revoked: true, updatedAt: FieldValue.serverTimestamp() });
  }
  return NextResponse.json({ ok: true });
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, DELETE, OPTIONS' } });
}
