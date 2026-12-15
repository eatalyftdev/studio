import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_MEDIA: Record<string, string> = {
  'gift-cards': 'https://runa.io/features/gift-cards',
  wallet: '',
  games: '',
  'money-transfer': '',
  esim: '',
  bus: '',
  hotel: '',
  handyman: '',
  nanny: '',
  realty: '',
  heroAppImage: '',
};

export async function GET(): Promise<NextResponse> {
  let heroMedia: { heroAppImage: string; screens: Array<{ url: string; label?: string }> } = {
    heroAppImage: '',
    screens: [],
  };
  try {
    if (isAdminConfigured()) {
      const db = getAdminFirestore();
      if (db) {
        const doc = await db.collection('system').doc('service_media').get();
        const media = doc.exists ? { ...DEFAULT_MEDIA, ...(doc.data()?.media ?? {}) } : { ...DEFAULT_MEDIA };

        // Canonical hero showcase media lives in settings/hero_media.
        const heroDoc = await db.collection('settings').doc('hero_media').get();
        if (heroDoc.exists) {
          const heroData = heroDoc.data() ?? {};
          const screens = Array.isArray(heroData.screens)
            ? heroData.screens
                .filter((s: unknown) => s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
                .map((s: { url: string; label?: unknown }) => ({
                  url: s.url,
                  ...(typeof s.label === 'string' && s.label ? { label: s.label } : {}),
                }))
                .slice(0, 4)
            : [];
          heroMedia = {
            heroAppImage: typeof heroData.heroAppImage === 'string' ? heroData.heroAppImage : '',
            screens,
          };
          if (heroMedia.heroAppImage) media.heroAppImage = heroMedia.heroAppImage;
        }

        return NextResponse.json({ media, heroMedia });
      }
    }
  } catch {
    // Fall back to defaults
  }
  return NextResponse.json({ media: DEFAULT_MEDIA, heroMedia });
}

export const POST = withAdminAuth(async (req: NextRequest, auth) => {
  const body = await req.json().catch(() => ({}));
  const incoming = body?.media && typeof body.media === 'object' ? body.media : {};
  const sanitized: Record<string, string> = {};
  for (const [k, v] of Object.entries(incoming)) {
    if (typeof v === 'string' && v.trim().length <= 500) {
      sanitized[k.slice(0, 60)] = v.trim();
    }
  }

  if (isAdminConfigured()) {
    const db = getAdminFirestore();
    if (db) {
      await db.collection('system').doc('service_media').set(
        { media: sanitized, updatedAt: new Date().toISOString(), updatedBy: auth.uid },
        { merge: true },
      );
    }
  }

  return NextResponse.json({ ok: true, media: { ...DEFAULT_MEDIA, ...sanitized } });
});