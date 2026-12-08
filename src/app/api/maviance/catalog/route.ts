import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getMavianceClient, isMavianceConfigured, MavianceError } from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Authenticated service discovery for every eligible EataLyft user.
 * No role restriction is applied. Merchant/service availability comes from
 * Maviance's account-specific live catalogue, never from a hardcoded list.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { allowed, resetAt } = serverRateLimit(
    auth.decoded.uid,
    '/api/maviance/catalog',
    30,
    60_000,
  );
  if (!allowed) return rateLimitResponse(resetAt);

  if (!isMavianceConfigured()) {
    return NextResponse.json({ error: 'MAVIANCE_NOT_CONFIGURED' }, { status: 503 });
  }

  try {
    const merchant = request.nextUrl.searchParams.get('merchant')?.trim();
    const client = getMavianceClient();
    const data = merchant
      ? await client.getServices(merchant)
      : await client.getMerchants();
    return NextResponse.json({
      success: true,
      scope: merchant ? 'services' : 'merchants',
      merchant: merchant || null,
      items: data,
    });
  } catch (error) {
    const status = error instanceof MavianceError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof MavianceError ? error.code : 'MAVIANCE_CATALOG_UNAVAILABLE',
    }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
