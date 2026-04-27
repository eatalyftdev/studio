/**
 * POST /api/ai/book-ride  —  Jarvis intent: BOOK_RIDE
 *
 * PHASE 1 STUB. Auth + rate limit live; business logic returns 501 until the
 * Jarvis Python service is wired through and we implement the real booking.
 *
 * Body (expected): { phone, pickup, dropoff, vehicleType?, fareCap?, notes? }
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
      intent: 'BOOK_RIDE',
      message: 'Endpoint accepted. Booking executor not yet implemented (Phase 1 stub).',
      received: { phone, pickup: body?.pickup, dropoff: body?.dropoff, vehicleType: body?.vehicleType },
    },
    { status: 501 },
  );
}
