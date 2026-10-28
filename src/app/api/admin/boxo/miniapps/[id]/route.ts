/**
 * GET|PATCH|DELETE /api/admin/boxo/miniapps/[id]
 *
 * Boxo miniapp registry admin — single entry (Part E1).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth, requireAdmin } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';

const PatchSchema = z.object({
  titleEn: z.string().trim().min(1).max(200).optional(),
  titleFr: z.string().trim().min(1).max(200).optional(),
  descriptionEn: z.string().optional(),
  descriptionFr: z.string().optional(),
  icon: z.string().optional(),
  countries: z.array(z.string().length(2)).optional(),
  currencies: z.array(z.string().length(3)).optional(),
  xafSupported: z.boolean().optional(),
  status: z.enum(['sandbox', 'live', 'hidden']).optional(),
  minAppVersion: z.string().optional(),
  platforms: z.array(z.enum(['ios', 'android', 'web'])).optional(),
  requiredUserFields: z.array(z.string()).optional(),
  consentTextEn: z.string().optional(),
  consentTextFr: z.string().optional(),
  killSwitch: z.boolean().optional(),
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const admin = await requireAdmin(request);
  if ('error' in admin) return admin.error;
  const { id } = await context.params;
  const db = getDb();
  const snap = await db.collection('boxo_miniapps').doc(id).get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.json({ ok: true, id: snap.id, ...snap.data() });
});

export const PATCH = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const admin = await requireAdmin(request);
  if ('error' in admin) return admin.error;
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getDb();
  const ref = db.collection('boxo_miniapps').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  await ref.set({
    ...parsed.data,
    updatedAt: new Date().toISOString(),
    updatedBy: decoded.uid,
  }, { merge: true });
  return NextResponse.json({ ok: true, id });
});

export const DELETE = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const admin = await requireAdmin(request);
  if ('error' in admin) return admin.error;
  const { id } = await context.params;
  const db = getDb();
  const ref = db.collection('boxo_miniapps').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  await ref.delete();
  return NextResponse.json({ ok: true, id });
});
