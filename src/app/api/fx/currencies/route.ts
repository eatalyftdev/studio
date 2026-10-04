/**
 * GET /api/fx/currencies — Selectable currency catalog (public).
 *
 * Powers the nav currency selector. Served from the Supabase `currencies`
 * mirror with a seeded fallback; cached 10 min. No auth, IP rate-limited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { loadCurrencyCatalog } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/currencies', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  try {
    const all = await loadCurrencyCatalog();
    const currencies = all.filter((c) => c.isSelectable);
    return NextResponse.json({
      base: 'XAF',
      currencies,
      count: currencies.length,
      degraded: currencies.length === 0,
    });
  } catch (err) {
    // Public nav endpoint, called on every page: never 5xx. The currency
    // selector degrades to an empty list instead of breaking the page.
    console.error('[fx/currencies] catalog unavailable:', (err as Error)?.message);
    return NextResponse.json(
      { base: 'XAF', currencies: [], count: 0, degraded: true },
      { status: 200 },
    );
  }
}
