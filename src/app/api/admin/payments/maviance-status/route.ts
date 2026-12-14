import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { isMavianceConfigured } from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (_request: NextRequest) => {
  return NextResponse.json({
    success: true,
    configured: isMavianceConfigured(),
    webhookSecretConfigured: Boolean(process.env.MAVIANCE_WEBHOOK_SECRET?.trim()),
    environment: process.env.MAVIANCE_ENVIRONMENT || process.env.EATALYFT_ENVIRONMENT || 'development',
  });
});
