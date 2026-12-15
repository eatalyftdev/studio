/**
 * GET /api/boxo/services[?sandbox=true]
 *
 * Lists the Boxo miniapp services the host may launch. App ids come from the
 * merged server registry (env `BOXO_MINIAPP_APP_IDS` / `BOXO_APP_ID_*` plus
 * Firestore `boxo_services/{appId}` overrides) — never invented client-side.
 * Authenticated with the EataLyft user's Firebase ID token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { getAdapter } from '@/lib/boxo';
import { getBoxoRegistry } from '@/lib/boxo/registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORY_LABELS: Record<string, string> = {
  esim: 'Travel eSIM',
  giftcards: 'Gift Cards',
  games: 'Game Top-Ups',
  billpay: 'Bill Payments',
  hotels: 'Hotels',
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const limit = serverRateLimit(getClientIp(request), '/api/boxo/services', 30, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.resetAt);

  const sandbox = request.nextUrl.searchParams.get('sandbox') === 'true';
  const entries = (await getBoxoRegistry()).filter((e) => e.active && e.appId);
  // Sandbox builds prefer sandbox-flagged entries when any exist; production
  // builds never surface sandbox-only entries.
  const scoped = sandbox
    ? entries.some((e) => e.sandbox)
      ? entries.filter((e) => e.sandbox)
      : entries
    : entries.filter((e) => !e.sandbox);

  const services = scoped.map((entry) => ({
    category: entry.category,
    appId: entry.appId,
    label: entry.label ?? getAdapter(entry.category)?.label ?? CATEGORY_LABELS[entry.category] ?? entry.category,
    sandbox: entry.sandbox,
    markupPercent: entry.markupPercent,
  }));

  return NextResponse.json(
    {
      success: true,
      sandbox,
      configured: services.length > 0,
      services,
    },
    { headers: { 'Cache-Control': 'no-store, private' } },
  );
}
