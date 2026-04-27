/**
 * GET /api/ai/order-status?phone=…&orderId=…  —  Jarvis intent: ORDER_STATUS
 *
 * PHASE 1 STUB. Auth live; status lookup returns 501.
 *
 * @security Bearer EATALYFT_API_KEY
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireJarvisKey } from '@/lib/jarvis-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = requireJarvisKey(req);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const phone = url.searchParams.get('phone')?.trim() || '';
  const orderId = url.searchParams.get('orderId')?.trim() || '';
  const kind = url.searchParams.get('kind')?.trim() || ''; // optional: ride|food|parcel|bus

  if (!phone && !orderId) {
    return NextResponse.json(
      { success: false, error: 'phone or orderId is required' },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      success: false,
      stub: true,
      intent: 'ORDER_STATUS',
      message: 'Endpoint accepted. Status lookup not yet implemented (Phase 1 stub).',
      received: { phone, orderId, kind },
    },
    { status: 501 },
  );
}
