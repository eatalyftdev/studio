import { NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { withAuth } from '@/lib/api-auth';
import { SERVICES } from '@/lib/services-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/promotions/feed — authenticated promo + ad feed for the user
 * dashboard. Private cache (~5 min). Promo codes come from the existing
 * admin-managed `promo_codes` collection (no duplication); admin ads come
 * from `promo_ads` when that collection exists. Empty feed → the dashboard
 * hides the section (never sample data in production).
 */
interface FeedPromo {
  kind: 'promo';
  id: string;
  tag: string;
  tagVariant: 'default' | 'success' | 'accent';
  title: string;
  description: string;
  code: string;
  expiresAt: string | null;
  actionUrl: string | null;
  art: string;
}

interface FeedAd {
  kind: 'ad';
  id: string;
  headline: string;
  body: string;
  cta: string;
  destination: string;
  art: string;
  priority: number;
}

function artFor(service: string): string {
  const s = String(service || '').toLowerCase();
  if (s.includes('bus')) return '/dashboard-assets/promo/promo-bus-banner.svg';
  if (s.includes('hotel') || s.includes('stay')) return '/dashboard-assets/promo/promo-hotel-banner.svg';
  return '/dashboard-assets/promo/promo-generic-ad.svg';
}

function appRouteFor(service: string): string | null {
  const s = String(service || '').toLowerCase();
  const found = SERVICES.find(
    (svc) => svc.slug === s || svc.name.toLowerCase().includes(s) || s.includes(svc.slug),
  );
  return found?.appRoute ?? null;
}

function msOf(v: unknown): number | null {
  if (!v) return null;
  if (typeof (v as { toDate?: unknown }).toDate === 'function') {
    try { return ((v as { toDate: () => Date }).toDate()).getTime(); } catch { return null; }
  }
  const t = new Date(v as string).getTime();
  return Number.isFinite(t) ? t : null;
}

export const GET = withAuth(async () => {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const now = Date.now();
  const promos: FeedPromo[] = [];
  try {
    const snap = await db.collection('promo_codes').where('isActive', '==', true).get();
    for (const d of snap.docs) {
      const p = d.data();
      const exp = msOf(p.validUntil);
      if (exp !== null && exp < now) continue; // expired
      if (typeof p.maxUses === 'number' && typeof p.usedCount === 'number' && p.usedCount >= p.maxUses) continue;
      const services: string[] = Array.isArray(p.applicableServices) ? p.applicableServices : [];
      const first = services[0] ?? '';
      const route = appRouteFor(first);
      const tag = p.discountType === 'percentage' ? `-${p.discountValue}%` : `-${Number(p.discountValue || 0).toLocaleString('en-US')} XAF`;
      promos.push({
        kind: 'promo',
        id: d.id,
        tag,
        tagVariant: 'default',
        title: String(p.name || 'Promo'),
        description: services.length > 0 ? `Valid on ${services.slice(0, 2).join(', ')}` : 'Limited-time offer',
        code: String(p.code || ''),
        expiresAt: exp ? new Date(exp).toISOString() : null,
        actionUrl: route ? `${route}?promo=${encodeURIComponent(String(p.code || ''))}` : null,
        art: artFor(first),
      });
    }
  } catch {
    // Feed degrades to ads-only / empty — never a 500 for the dashboard.
  }

  const ads: FeedAd[] = [];
  try {
    const snap = await db
      .collection('promo_ads')
      .where('isActive', '==', true)
      .get();
    for (const d of snap.docs) {
      const a = d.data();
      const start = msOf(a.startsAt) ?? 0;
      const end = msOf(a.endsAt) ?? Number.MAX_SAFE_INTEGER;
      if (now < start || now > end) continue;
      const dest = String(a.destination || '');
      if (!dest.startsWith('/') && !/^https:\/\//.test(dest)) continue; // allowlist: internal or https
      ads.push({
        kind: 'ad',
        id: d.id,
        headline: String(a.headline || 'Sponsored'),
        body: String(a.body || ''),
        cta: String(a.cta || 'Learn more'),
        destination: dest,
        art: String(a.art || '/dashboard-assets/promo/promo-generic-ad.svg'),
        priority: Number(a.priority ?? 0),
      });
    }
    ads.sort((x, y) => y.priority - x.priority);
  } catch {
    // No ads collection yet — promos only.
  }

  return NextResponse.json(
    { promos, ads },
    { headers: { 'Cache-Control': 'private, max-age=300' } },
  );
}, { rateLimitConfig: { max: 30, windowMs: 60_000 } });
