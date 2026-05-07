/**
 * @fileOverview GET /api/admin/whatsapp/meta-status
 *
 * Returns the configuration and live health status of the Meta WhatsApp Cloud API
 * integration. Calls GET /{PHONE_NUMBER_ID} on the Graph API to verify the token
 * and retrieve the linked phone number details.
 *
 * @security Firebase ID token required + admin role
 */

import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { checkMetaStatus } from '@/lib/meta-whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (): Promise<NextResponse> => {
  const status = await checkMetaStatus();

  return NextResponse.json({
    ok:          status.ok,
    configured:  status.configured,
    provider:    'meta',
    phoneNumber: status.phoneNumber,
    displayName: status.displayPhoneNumber,
    quality:     status.qualityRating,
    error:       status.error,
    checkedAt:   new Date().toISOString(),
  });
}, 'settings');
