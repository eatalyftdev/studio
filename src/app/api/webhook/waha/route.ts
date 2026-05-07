/**
 * @fileOverview WAHA Inbound Webhook — DEPRECATED
 *
 * The self-hosted WAHA gateway has been retired. All inbound WhatsApp messages
 * are now received through the Meta Cloud API webhook at:
 *   POST /api/whatsapp/meta-webhook
 *
 * This endpoint returns 410 Gone so any misconfigured WAHA instance gets a
 * clear error instead of silently succeeding.
 */

import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      error:    'WAHA_RETIRED',
      message:  'The WAHA self-hosted gateway has been retired. Use the Meta Cloud API webhook at /api/whatsapp/meta-webhook.',
      docs:     'https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks',
    },
    { status: 410 },
  );
}

export async function GET() {
  return NextResponse.json(
    { status: 'deprecated', replacedBy: '/api/whatsapp/meta-webhook' },
    { status: 410 },
  );
}
