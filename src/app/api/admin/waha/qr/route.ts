/**
 * @fileOverview GET /api/admin/waha/qr
 * Proxies to WAHA gateway GET /qr, returns base64 QR code image.
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { createHmac } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GATEWAY_URL    = process.env.WAHA_GATEWAY_URL  || 'http://localhost:3005';
const GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';

function sign(body: string): string {
  return createHmac('sha256', GATEWAY_SECRET).update(body).digest('hex');
}

export const GET = withAdminAuth(async (_req: NextRequest): Promise<NextResponse> => {
  const rawBody = JSON.stringify({});

  try {
    const res = await fetch(`${GATEWAY_URL}/qr`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'QR unavailable' }, { status: 502 });
    }

    const data = await res.json() as { qr?: string };
    return NextResponse.json({ success: true, qr: data.qr ?? null });
  } catch {
    return NextResponse.json({ success: false, error: 'Gateway unreachable' }, { status: 502 });
  }
}, 'settings');
