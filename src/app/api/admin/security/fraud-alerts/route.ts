/**
 * Fraud & AML alerts (Phase 3).
 *
 *   GET   /api/admin/security/fraud-alerts — latest alerts (engine writes
 *         one on every deviation-guard rejection; admins can raise manual ones).
 *   POST  /api/admin/security/fraud-alerts — { title, detail?, severity? }.
 *   PATCH /api/admin/security/fraud-alerts — { id, status } resolve/reopen.
 *
 * Collection: `fraud_alerts`. Auth: `settings` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'fraud_alerts';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const snap = await db.collection(COLLECTION).orderBy('createdAt', 'desc').limit(limit).get()
    .catch(() => null);
  if (!snap) return NextResponse.json({ items: [] });
  return NextResponse.json({
    items: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}, 'settings');

const RaiseBody = z.object({
  title: z.string().min(3).max(160),
  detail: z.string().max(2000).optional(),
  severity: z.enum(['low', 'medium', 'high']).optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = RaiseBody.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const ref = await db.collection(COLLECTION).add({
    title: parsed.data.title,
    detail: parsed.data.detail ?? null,
    severity: parsed.data.severity ?? 'medium',
    status: 'open',
    source: `manual:${auth.uid}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return NextResponse.json({ success: true, id: ref.id });
}, 'settings');

const ResolveBody = z.object({
  id: z.string().min(1),
  status: z.enum(['open', 'investigating', 'resolved', 'dismissed']),
});

export const PATCH = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = ResolveBody.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.collection(COLLECTION).doc(parsed.data.id).set(
    { status: parsed.data.status, updatedBy: auth.uid, updatedAt: new Date() },
    { merge: true },
  );
  return NextResponse.json({ success: true });
}, 'settings');
