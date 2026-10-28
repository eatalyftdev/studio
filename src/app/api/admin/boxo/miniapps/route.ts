/**
 * GET|POST /api/admin/boxo/miniapps
 *
 * Boxo miniapp registry admin (Part E1). Lists or creates registry entries.
 * Admin-only; service_role bypasses RLS so the route uses the admin SDK.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth, requireAdmin } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';

const MiniappSchema = z.object({
  appId: z.string().trim().min(1).max(250),
  category: z.enum(['games', 'esim', 'giftcards', 'billpay', 'hotels']),
  titleEn: z.string().trim().min(1).max(200),
  titleFr: z.string().trim().min(1).max(200),
  descriptionEn: z.string().optional(),
  descriptionFr: z.string().optional(),
  icon: z.string().optional(),
  countries: z.array(z.string().length(2)).optional(),
  currencies: z.array(z.string().length(3)).optional(),
  xafSupported: z.boolean().default(false),
  status: z.enum(['sandbox', 'live', 'hidden']).default('sandbox'),
  minAppVersion: z.string().optional(),
  platforms: z.array(z.enum(['ios', 'android', 'web'])).optional(),
  requiredUserFields: z.array(z.string()).optional(),
  consentTextEn: z.string().optional(),
  consentTextFr: z.string().optional(),
  killSwitch: z.boolean().default(false),
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }): Promise<NextResponse> => {
  const admin = await requireAdmin(request);
  if ('error' in admin) return admin.error;
  const db = getDb();
  const snap = await db.collection('boxo_miniapps').orderBy('created_at', 'desc').get();
  return NextResponse.json({
    ok: true,
    miniapps: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
});

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }): Promise<NextResponse> => {
  const admin = await requireAdmin(request);
  if ('error' in admin) return admin.error;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = MiniappSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getDb();
  const docRef = db.collection('boxo_miniapps').doc();
  const now = new Date().toISOString();
  await docRef.set({
    appId: parsed.data.appId,
    category: parsed.data.category,
    titleEn: parsed.data.titleEn,
    titleFr: parsed.data.titleFr,
    descriptionEn: parsed.data.descriptionEn ?? null,
    descriptionFr: parsed.data.descriptionFr ?? null,
    icon: parsed.data.icon ?? null,
    countries: parsed.data.countries ?? [],
    currencies: parsed.data.currencies ?? [],
    xafSupported: parsed.data.xafSupported,
    status: parsed.data.status,
    minAppVersion: parsed.data.minAppVersion ?? null,
    platforms: parsed.data.platforms ?? [],
    requiredUserFields: parsed.data.requiredUserFields ?? [],
    consentTextEn: parsed.data.consentTextEn ?? null,
    consentTextFr: parsed.data.consentTextFr ?? null,
    killSwitch: parsed.data.killSwitch,
    createdAt: now,
    updatedAt: now,
    updatedBy: decoded.uid,
  });
  return NextResponse.json({ ok: true, id: docRef.id }, { status: 201 });
});
