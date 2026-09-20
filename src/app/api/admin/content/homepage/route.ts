/**
 * Homepage CMS (Phase 3) — `system/content/homepage` Firestore doc.
 *   GET  — current blocks (hero, marquee, testimonials, faq teasers).
 *   POST — merge-update blocks { hero?, marquee?, testimonials?, faq? }.
 * Auth: `content` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DOC = 'system/content/homepage';

export const GET = withAdminAuth(async () => {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const snap = await db.doc(DOC).get().catch(() => null);
  return NextResponse.json({ content: snap?.exists ? snap.data() : {} });
}, 'content');

const BlockSchema = z.object({
  hero: z.record(z.string(), z.unknown()).optional(),
  marquee: z.record(z.string(), z.unknown()).optional(),
  testimonials: z.record(z.string(), z.unknown()).optional(),
  faq: z.record(z.string(), z.unknown()).optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BlockSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { hero?, marquee?, testimonials?, faq? }.' }, { status: 400 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.doc(DOC).set({ ...parsed.data, updatedBy: auth.uid, updatedAt: new Date() }, { merge: true });
  try {
    await db.collection('audit_logs').add({
      action: 'content:homepage:update',
      actor_id: auth.uid,
      target_id: DOC,
      target_type: 'content',
      details: Object.keys(parsed.data),
      created_at: new Date(),
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'content');
