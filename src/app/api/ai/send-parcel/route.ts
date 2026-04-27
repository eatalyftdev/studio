/**
 * POST /api/ai/send-parcel  —  Jarvis intent: SEND_PARCEL
 *
 * PHASE 1 STUB. Auth + rate limit live; logic returns 501.
 * Body (expected): { phone, pickup, dropoff, weight?, speedTier?, notes? }
 *
 * @security Bearer EATALYFT_API_KEY
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireJarvisKey } from '@/lib/jarvis-auth';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = requireJarvisKey(req);
  if (!auth.ok) return auth.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const phone = (body?.phone || '').toString().trim();
  if (!phone) {
    return NextResponse.json({ success: false, error: 'phone is required' }, { status: 400 });
  }

  const quota = await consumeJarvisQuota(phone);
  if (!quota.success) {
    return NextResponse.json(
      { success: false, error: 'Rate limit exceeded', retryAfter: quota.retryAfter },
      { status: 429 },
    );
  }

  return NextResponse.json(
    {
      success: false,
      stub: true,
      intent: 'SEND_PARCEL',
      message: 'Endpoint accepted. Parcel executor not yet implemented (Phase 1 stub).',
      received: {
        phone,
        pickup: body?.pickup,
        dropoff: body?.dropoff,
        weight: body?.weight,
        speedTier: body?.speedTier,
      },
    },
    { status: 501 },
  );
}
