/**
 * GET /api/admin/notify/templates — all template overrides (notifications:view).
 * PUT /api/admin/notify/templates { event, en: {title, body}, fr: {title, body} }
 *   — override (notifications:manage). Empty strings clear the override.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LangSchema = z.object({ title: z.string().max(160), body: z.string().max(500) });
const PutSchema = z.object({
  event: z.string().min(1).max(64),
  en: LangSchema,
  fr: LangSchema,
});

export const GET = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const db = getAdminFirestore();
  const out: Record<string, unknown> = {};
  if (db) {
    const snap = await db.collection(NOTIFY_COLLECTIONS.TEMPLATES).limit(100).get().catch(() => null);
    snap?.docs.forEach((d) => { out[d.id] = d.data(); });
  }
  return NextResponse.json({ templates: out });
}, 'notifications:view');

export const PUT = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PutSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const { event, en, fr } = parsed.data;
  const empty = !en.title && !en.body && !fr.title && !fr.body;
  if (empty) {
    await db.collection(NOTIFY_COLLECTIONS.TEMPLATES).doc(event).delete().catch(() => {});
  } else {
    await db.collection(NOTIFY_COLLECTIONS.TEMPLATES).doc(event).set(
      { en, fr, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  }
  return NextResponse.json({ ok: true, cleared: empty });
}, 'notifications:manage');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, PUT, OPTIONS' } });
}
