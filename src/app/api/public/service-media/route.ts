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
  try {
    if (isAdminConfigured()) {
      const db = getAdminFirestore();
      if (db) {
        const doc = await db.collection('system').doc('service_media').get();
        if (doc.exists) {
          return NextResponse.json({
            media: { ...DEFAULT_MEDIA, ...(doc.data()?.media ?? {}) },
          });
        }
      }
    }
  } catch {
    // Fall back to defaults
  }
  return NextResponse.json({ media: DEFAULT_MEDIA });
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