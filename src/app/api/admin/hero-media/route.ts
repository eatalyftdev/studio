import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, getClientIp } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ── Constants ──

const HERO_MEDIA_DOC = 'hero_media';
const MAX_SCREENS = 4;
const MAX_URL_LENGTH = 500;

// ── Schemas ──

const ScreenSchema = z.object({
  url: z.string().trim().max(MAX_URL_LENGTH),
  label: z.string().trim().max(80).optional(),
});

const HeroMediaBody = z.object({
  heroAppImage: z.string().trim().max(MAX_URL_LENGTH).optional(),
  screens: z.array(ScreenSchema).max(MAX_SCREENS).optional(),
});

// ── Helpers ──

function isSafeUrl(value: string): boolean {
  return value.startsWith('/') || /^https?:\/\//i.test(value);
}

// ── Routes ──

export const GET = withAdminAuth(async () => {
  try {
    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ heroAppImage: '', screens: [] });
    }
    const doc = await db.collection('settings').doc(HERO_MEDIA_DOC).get();
    const data = doc.exists ? doc.data() ?? {} : {};
    return NextResponse.json({
      heroAppImage: typeof data.heroAppImage === 'string' ? data.heroAppImage : '',
      screens: Array.isArray(data.screens) ? data.screens : [],
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : null,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load hero media.';
    return NextResponse.json({ error: 'HERO_MEDIA_UNAVAILABLE', message }, { status: 503 });
  }
});

export const POST = withAdminAuth(async (request: NextRequest, auth) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const parsed = HeroMediaBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_HERO_MEDIA', issues: parsed.error.flatten() }, { status: 400 });
  }

  const screens = (parsed.data.screens ?? [])
    .map((s) => ({ url: s.url.trim(), label: s.label?.trim() || undefined }))
    .filter((s) => s.url.length > 0 && isSafeUrl(s.url))
    .slice(0, MAX_SCREENS);

  const heroAppImage = parsed.data.heroAppImage?.trim() ?? '';
  if (heroAppImage && !isSafeUrl(heroAppImage)) {
    return NextResponse.json({ error: 'INVALID_HERO_MEDIA', message: 'heroAppImage must be an http(s) URL or site-relative path.' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'HERO_MEDIA_UNAVAILABLE', message: 'Firestore is not configured.' }, { status: 503 });
  }

  const updatedAt = new Date().toISOString();
  await db.collection('settings').doc(HERO_MEDIA_DOC).set(
    {
      heroAppImage,
      screens,
      updatedBy: auth.uid,
      updatedAt,
    },
    { merge: true },
  );

  await writeAdminAuditLog({
    actorUid: auth.uid,
    actorEmail: auth.email ?? null,
    actorRole: auth.role ?? null,
    action: 'hero_media_updated',
    targetType: 'settings',
    targetId: HERO_MEDIA_DOC,
    details: { screenCount: screens.length, hasHeroAppImage: Boolean(heroAppImage) },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true, heroAppImage, screens, updatedAt });
}, 'content');
