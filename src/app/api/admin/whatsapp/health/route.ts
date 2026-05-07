/**
 * GET /api/admin/whatsapp/health
 *
 * Verifies that the Meta WhatsApp Cloud API is properly configured.
 * Pings the Graph API to validate the token and phone number ID.
 *
 * Returns: { status: "ok"|"error", phoneNumberId, wabaId, tokenValid, ... }
 */

import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { checkMetaStatus } from '@/lib/meta-whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (): Promise<NextResponse> => {
  const token = process.env.WHATSAPP_SYSTEM_USER_TOKEN || process.env.WHATSAPP_TOKEN || '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.PHONE_NUMBER_ID || '';
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const apiVersion = process.env.WHATSAPP_API_VERSION || 'v23.0';

  const metaStatus = await checkMetaStatus();

  return NextResponse.json({
    status: metaStatus.ok ? 'ok' : 'error',
    provider: 'meta',
    apiVersion,
    phoneNumberId: phoneNumberId || null,
    wabaId: wabaId || null,
    tokenSet: Boolean(token),
    tokenValid: metaStatus.ok,
    displayName: metaStatus.displayPhoneNumber ?? null,
    qualityRating: metaStatus.qualityRating ?? null,
    error: metaStatus.error ?? null,
    webhookUrl: `${process.env.NEXT_PUBLIC_BASE_URL ?? ''}/api/webhooks/whatsapp`,
    checkedAt: new Date().toISOString(),
    envVars: {
      WHATSAPP_SYSTEM_USER_TOKEN: Boolean(process.env.WHATSAPP_SYSTEM_USER_TOKEN || process.env.WHATSAPP_TOKEN),
      WHATSAPP_PHONE_NUMBER_ID: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.PHONE_NUMBER_ID),
      WHATSAPP_BUSINESS_ACCOUNT_ID: Boolean(wabaId),
      WHATSAPP_VERIFY_TOKEN: Boolean(process.env.WHATSAPP_VERIFY_TOKEN || process.env.WEBHOOK_VERIFY_TOKEN),
      WHATSAPP_APP_SECRET: Boolean(process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET),
      WHATSAPP_ADMIN_NUMBER: Boolean(process.env.WHATSAPP_ADMIN_NUMBER),
    },
  });
}, 'settings');
