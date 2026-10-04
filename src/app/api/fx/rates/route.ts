/**
 * GET /api/fx/rates — Public current-rate board.
 *
 * Drives the marketing rate calculator and the currency selector (Phase 3/4).
 * Cache-aside via Redis (see store.ts); no auth, IP rate-limited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { loadCurrentRates, loadFxConfig, loadLastRefresh } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/rates', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  try {
    const [config, rates, last] = await Promise.all([
      loadFxConfig(),
      loadCurrentRates(),
      loadLastRefresh(),
    ]);
    const now = Date.now();
    const stale = rates.length === 0 || rates.every(
      (p) => (now - new Date(p.fetchedAt).getTime()) / 1000 > config.staleAfterSeconds,
    );
    return NextResponse.json({
      pivot: config.pivot,
      rates: rates.map((p) => ({
        base: p.base,
        quote: p.quote,
        rate: p.rate,
        source: p.source,
        fetchedAt: p.fetchedAt,
        isManualOverride: p.isManualOverride,
      })),
      count: rates.length,
      stale,
      degraded: rates.length === 0,
      lastRefresh: last,
    });
  } catch (err) {
    // Public endpoint called on every page: never 5xx. Answer a well-formed
    // empty board the UI can render, and flag it degraded + stale so callers
    // know not to present these as live rates.
    console.error('[fx/rates] falling back to empty board:', (err as Error)?.message);
    return NextResponse.json(
      {
        pivot: 'XAF',
        rates: [],
        count: 0,
        stale: true,
        degraded: true,
        lastRefresh: null,
      },
      { status: 200 },
    );
  }
}
