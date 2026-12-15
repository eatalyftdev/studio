/**
 * GET /api/boxo/services[?sandbox=true]
 *
 * Lists the Boxo miniapp services the mobile host may launch. App ids come
 * from the server-side Showroom registry (`BOXO_MINIAPP_APP_IDS`) — never
 * invented client-side — and labels come from the per-category adapters.
 * Authenticated with the EataLyft user's Firebase ID token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { getAdapter } from '@/lib/boxo';
import { registryCategories } from '@/lib/boxo/registry';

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
  const categories = registryCategories();

  const services = Object.entries(categories)
    .filter(([, appId]) => typeof appId === 'string' && appId.length > 0)
    .map(([category, appId]) => ({
      category,
      appId,
      label: getAdapter(category)?.label ?? CATEGORY_LABELS[category] ?? category,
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
