import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { withAuth } from '@/lib/api-auth';
import { SERVICES } from '@/lib/services-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/promotions/feed — authenticated promo + ad feed (Item 3).
 * Default-deny: a code surfaces ONLY with showInFeed === true AND a
 * matching audience. Creator/influencer/staff/referral/personal codes
 * (creatorId set and not 'none') are never broadcast — referral codes are
 * shared owner-to-user, never platform-wide. Output is an allowlist of
 * card fields only (no counters, owner ids, notes). Redemption never
 * trusts this feed: discounts are re-validated from the doc at apply time.
 */
interface FeedPromo {
  kind: 'promo';
  id: string;
  tag: string;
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

interface Audience {
  roles?: string[];
  countries?: string[];
  services?: string[];
  newUsersOnly?: boolean;
  newUserDays?: number;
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

/** Audience gate. Country matching is client-asserted (?country=) and noted. Exported for unit tests. */
export function audienceOk(aud: Audience | undefined, ctx: { role: string | null; country: string | null; createdMs: number | null; service: string | null }): boolean {
  if (!aud) return true;
  if (aud.roles && aud.roles.length > 0) {
    if (!ctx.role || !aud.roles.map((r) => r.toLowerCase()).includes(ctx.role.toLowerCase())) return false;
  }
  if (aud.services && aud.services.length > 0) {
    if (!ctx.service) return false;
    const want = aud.services.map((s) => s.toLowerCase());
    if (!want.some((s) => ctx.service!.toLowerCase().includes(s) || s.includes(ctx.service!.toLowerCase()))) return false;
  }
  if (aud.countries && aud.countries.length > 0) {
    if (!ctx.country || !aud.countries.map((c) => c.toUpperCase()).includes(ctx.country.toUpperCase())) return false;
  }
  if (aud.newUsersOnly) {
    if (!ctx.createdMs) return false;
    const days = Number(aud.newUserDays ?? 30);
    if (Date.now() - ctx.createdMs > days * 86_400_000) return false;
  }
  return true;
}

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const params = request.nextUrl.searchParams;
  const reqService = params.get('service');
  const reqCountry = params.get('country');

  // Caller context for audience matching (server truth only).
  let role: string | null = null;
  let createdMs: number | null = null;
  try {
    const auth = getAdminAuth();
    const rec = await auth?.getUser(decoded.uid);
    role = ((rec?.customClaims as { role?: string } | undefined)?.role ?? null) as string | null;
    const ct = rec?.metadata?.creationTime;
    createdMs = ct ? new Date(ct).getTime() : null;
  } catch { /* audience defaults to no-match for role/new-user gates */ }

  const now = Date.now();
  const promos: FeedPromo[] = [];
  try {
    const snap = await db.collection('promo_codes').where('showInFeed', '==', true).get();
    for (const d of snap.docs) {
      const p = d.data();
      const exp = msOf(p.validUntil);
      if (exp !== null && exp < now) continue;
      if (typeof p.maxUses === 'number' && typeof p.usedCount === 'number' && p.usedCount >= p.maxUses) continue;
      // Referral/personal/staff codes are never broadcast.
      const creator = p.creatorId;
      if (creator && creator !== 'none') continue;
      const aud = (p.audience ?? undefined) as Audience | undefined;
      if (!audienceOk(aud, { role, country: reqCountry, createdMs, service: reqService })) continue;
      const services: string[] = Array.isArray(p.applicableServices) ? p.applicableServices : [];
      const first = services[0] ?? '';
      const route = appRouteFor(first);
      const tag = p.discountType === 'percentage' ? `-${p.discountValue}%` : `-${Number(p.discountValue || 0).toLocaleString('en-US')} XAF`;
      promos.push({
        kind: 'promo',
        id: d.id,
        tag,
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
    const snap = await db.collection('promo_ads').where('isActive', '==', true).get();
    for (const d of snap.docs) {
      const a = d.data();
      const start = msOf(a.startsAt) ?? 0;
      const end = msOf(a.endsAt) ?? Number.MAX_SAFE_INTEGER;
      if (now < start || now > end) continue;
      const dest = String(a.destination || '');
      if (!dest.startsWith('/') && !/^https:\/\//.test(dest)) continue;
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
