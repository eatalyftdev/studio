/**
 * GET /api/fx/detect — Country → currency detection (public).
 *
 * Detection chain (first hit wins, see src/lib/fx/geo.ts):
 *   1. Explicit override — `?country=CM` or `x-app-country` header (for testing).
 *   2. CDN geo headers — `x-vercel-ip-country` (Vercel), `cf-ipcountry` (Cloudflare).
 *   3. `Accept-Language` region subtag (fr-CM → CM).
 *   4. Default — CM / XAF (platform home market and base currency).
 *
 * Currency comes from Supabase `country_currency_map` (service-role read),
 * with a static fallback covering the seeded map. No auth, IP rate-limited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { safeGetJSON, safeSetJSON } from '@/lib/redis/helpers';
import { detectCountry, fallbackCurrencyFor, HOME_COUNTRY, HOME_CURRENCY } from '@/lib/fx/geo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function currencyForCountry(country: string): Promise<{ currency: string; isSupported: boolean }> {
  const key = `fx:detect:${country}`;
  const cached = await safeGetJSON<{ currency: string; isSupported: boolean }>(key);
  if (cached) return cached;
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('country_currency_map').doc(country).get();
      if (snap.exists) {
        const row = snap.data() as { default_currency: string; is_supported: boolean } | undefined;
        if (row?.default_currency) {
          const result = { currency: row.default_currency, isSupported: row.is_supported === true };
          await safeSetJSON(key, result, 3600);
          return result;
        }
      }
    }
  } catch {
    // fall through to static map
  }
  return fallbackCurrencyFor(country);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/detect', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  try {
    const params = request.nextUrl.searchParams;
    const { country, via: detectedVia } = detectCountry({
      override: params.get('country') || request.headers.get('x-app-country'),
      vercelCountry: request.headers.get('x-vercel-ip-country'),
      cfCountry: request.headers.get('cf-ipcountry'),
      acceptLanguage: request.headers.get('accept-language'),
    });

    const { currency, isSupported } = await currencyForCountry(country);
    return NextResponse.json({ country, currency, isSupported, detectedVia });
  } catch (err) {
    // Public endpoint on every page: never 5xx. Fall back to the platform home
    // market, which is also the documented default in the detection chain.
    console.error('[fx/detect] detection failed, using home default:', (err as Error)?.message);
    return NextResponse.json(
      { country: HOME_COUNTRY, currency: HOME_CURRENCY, isSupported: true, detectedVia: 'fallback', degraded: true },
      { status: 200 },
    );
  }
}
