import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/api-auth';
import { loadServicePricingPolicy, saveServicePricingPolicy } from '@/lib/pricing/service-pricing-store';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { getClientIp } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PricingBody = z.object({
  version: z.number().int().positive().optional(),
  platformFeePercent: z.number().min(0).max(100),
  boxoMarkupPercent: z.object({
    esim: z.number().min(0).max(100),
    giftcards: z.number().min(0).max(100),
    games: z.number().min(0).max(100),
    billpay: z.number().min(0).max(100),
    hotels: z.number().min(0).max(100),
    other: z.number().min(0).max(100),
  }),
  partnerCommissionPercent: z.number().min(0).max(100).optional(),
  busBookingFeeMinor: z.number().min(0).optional(),
  withdrawalFeeMinor: z.number().min(0).optional(),
});

export const GET = withAdminAuth(async (_request, auth) => {
  try {
    const policy = await loadServicePricingPolicy();
    return NextResponse.json({
      policy,
      canManage: auth.permissions.includes('*') || auth.permissions.includes('fees.manage'),
    });
  } catch (error) {
    return NextResponse.json({
      error: 'PRICING_CONFIG_UNAVAILABLE',
      message: error instanceof Error ? error.message : 'Could not load pricing policy.',
    }, { status: 503 });
  }
}, 'fees.read');

export const POST = withAdminAuth(async (request: NextRequest, auth) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const parsed = PricingBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_PRICING_POLICY', issues: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const policy = await saveServicePricingPolicy({
      version: parsed.data.version ?? 1,
      platformFeePercent: parsed.data.platformFeePercent,
      boxoMarkupPercent: parsed.data.boxoMarkupPercent,
      boxoCombinedFeeMinPercent: 3,
      boxoCombinedFeeMaxPercent: 5,
      partnerCommissionPercent: parsed.data.partnerCommissionPercent ?? 0,
      busBookingFeeMinor: parsed.data.busBookingFeeMinor ?? 200,
      withdrawalFeeMinor: parsed.data.withdrawalFeeMinor ?? 0,
    }, auth.uid);
    await writeAdminAuditLog({
      actorUid: auth.uid,
      actorEmail: auth.email ?? null,
      actorRole: auth.role ?? null,
      action: 'pricing_updated',
      targetType: 'platform_config',
      targetId: 'pricing',
      details: {
        platformFeePercent: policy.platformFeePercent,
        boxoMarkupPercent: policy.boxoMarkupPercent,
        partnerCommissionPercent: policy.partnerCommissionPercent,
        busBookingFeeMinor: policy.busBookingFeeMinor,
        withdrawalFeeMinor: policy.withdrawalFeeMinor,
      },
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ success: true, policy });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save pricing policy.';
    return NextResponse.json({ error: 'PRICING_POLICY_REJECTED', message }, { status: 400 });
  }
}, 'fees.manage');
