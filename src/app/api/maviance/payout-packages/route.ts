import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getMavianceClient, isMavianceConfigured, MavianceError } from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Dynamic Maviance cash-in packages used later by withdrawal/disbursement flows. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { allowed, resetAt } = serverRateLimit(
    getClientIp(request),
    `/api/maviance/payout-packages:${auth.decoded.uid}`,
    20,
    60_000,
  );
  if (!allowed) return rateLimitResponse(resetAt);

  if (!isMavianceConfigured()) {
    return NextResponse.json({ error: 'MAVIANCE_NOT_CONFIGURED' }, { status: 503 });
  }

  const merchant = request.nextUrl.searchParams.get('merchant')?.trim() || undefined;
  const serviceid = request.nextUrl.searchParams.get('serviceid')?.trim() || undefined;
  if ((merchant && merchant.length > 120) || (serviceid && serviceid.length > 120)) {
    return NextResponse.json({ error: 'INVALID_CATALOG_FILTER' }, { status: 400 });
  }

  try {
    const items = await getMavianceClient().getPayoutPackages(merchant, serviceid);
    return NextResponse.json({ success: true, direction: 'payout', items });
  } catch (error) {
    const status = error instanceof MavianceError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof MavianceError ? error.code : 'MAVIANCE_CATALOG_UNAVAILABLE',
    }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
