import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { loadServicePricingPolicy } from '@/lib/pricing/service-pricing-store';
import { calculatePlatformPrice, type PricedService } from '@/lib/pricing/service-pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SERVICE_MAP: Record<string, Exclude<PricedService, 'boxo' | 'bus_ticket'>> = {
  Ride: 'ride',
  ride: 'ride',
  Food: 'food',
  food: 'food',
  Parcel: 'parcel',
  parcel: 'parcel',
  Handyman: 'handyman',
  handyman: 'handyman',
  Nanny: 'nanny',
  nanny: 'nanny',
  Hotel: 'hotel',
  hotel: 'hotel',
  maviance_airtime: 'maviance_airtime',
  maviance_data: 'maviance_data',
  maviance_bill: 'maviance_bill',
  maviance_voucher: 'maviance_voucher',
  maviance_subscription: 'maviance_subscription',
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { allowed, resetAt } = serverRateLimit(
    getClientIp(request),
    `/api/pricing/quote:${auth.decoded.uid}`,
    30,
    60_000,
  );
  if (!allowed) return rateLimitResponse(resetAt);

  const serviceType = request.nextUrl.searchParams.get('serviceType') ?? '';
  const baseAmount = Number(request.nextUrl.searchParams.get('baseAmount'));
  const service = SERVICE_MAP[serviceType];
  if (!service || !Number.isSafeInteger(baseAmount) || baseAmount < 0 || baseAmount > 100_000_000) {
    return NextResponse.json({ error: 'INVALID_PRICING_REQUEST' }, { status: 400 });
  }

  try {
    const policy = await loadServicePricingPolicy();
    const quote = calculatePlatformPrice(service, baseAmount, policy);
    return NextResponse.json({ success: true, quote });
  } catch (error) {
    return NextResponse.json({
      error: 'PRICING_QUOTE_FAILED',
      message: error instanceof Error ? error.message : 'Could not calculate the price.',
    }, { status: 503 });
  }
}
