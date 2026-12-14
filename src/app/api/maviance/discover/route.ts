import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getMavianceClient, isMavianceConfigured, MavianceError } from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type DiscoveryType = 'topup' | 'voucher' | 'product' | 'bill' | 'subscription' | 'verify';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { allowed, resetAt } = serverRateLimit(
    getClientIp(request),
    `/api/maviance/discover:${auth.decoded.uid}`,
    20,
    60_000,
  );
  if (!allowed) return rateLimitResponse(resetAt);

  if (!isMavianceConfigured()) {
    return NextResponse.json({ error: 'MAVIANCE_NOT_CONFIGURED' }, { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  const type = params.get('type') as DiscoveryType | null;
  const merchant = params.get('merchant')?.trim() ?? '';
  const serviceid = params.get('serviceid')?.trim() ?? '';
  const serviceNumber = params.get('serviceNumber')?.trim() ?? '';

  if (!type || !['topup', 'voucher', 'product', 'bill', 'subscription', 'verify'].includes(type)) {
    return NextResponse.json({ error: 'INVALID_DISCOVERY_TYPE' }, { status: 400 });
  }
  if (merchant.length > 120 || serviceid.length > 120 || serviceNumber.length > 120) {
    return NextResponse.json({ error: 'INVALID_DISCOVERY_PARAMETERS' }, { status: 400 });
  }
  if ((type === 'bill' || type === 'subscription' || type === 'verify') && (!merchant || !serviceid || !serviceNumber)) {
    return NextResponse.json({ error: 'MERCHANT_SERVICE_AND_NUMBER_REQUIRED' }, { status: 400 });
  }

  try {
    const client = getMavianceClient();
    let data: unknown;
    switch (type) {
      case 'topup':
        data = await client.getTopups(merchant || undefined, serviceid || undefined);
        break;
      case 'voucher':
        data = await client.getVouchers(merchant || undefined, serviceid || undefined);
        break;
      case 'product':
        data = await client.getProducts(merchant || undefined, serviceid || undefined);
        break;
      case 'bill':
        data = await client.getBills(merchant, serviceid, serviceNumber);
        break;
      case 'subscription':
        data = await client.getSubscriptions(merchant, serviceid, serviceNumber);
        break;
      case 'verify':
        data = await client.verifyServiceNumber(merchant, serviceid, serviceNumber);
        break;
    }
    return NextResponse.json({ success: true, type, data });
  } catch (error) {
    const status = error instanceof MavianceError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof MavianceError ? error.code : 'MAVIANCE_DISCOVERY_FAILED',
    }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
