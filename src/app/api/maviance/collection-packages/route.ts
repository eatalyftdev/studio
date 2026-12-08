import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getMavianceClient, isMavianceConfigured, MavianceError } from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function listPackages(request: NextRequest, direction: 'collection' | 'payout') {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { allowed, resetAt } = serverRateLimit(
    getClientIp(request),
    `/api/maviance/${direction}-packages:${auth.decoded.uid}`,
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
    const client = getMavianceClient();
    const items = direction === 'collection'
      ? await client.getCollectionPackages(merchant, serviceid)
      : await client.getPayoutPackages(merchant, serviceid);
    return NextResponse.json({ success: true, direction, items });
  } catch (error) {
    const status = error instanceof MavianceError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof MavianceError ? error.code : 'MAVIANCE_CATALOG_UNAVAILABLE',
    }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}

export async function GET(request: NextRequest) {
  return listPackages(request, 'collection');
}
