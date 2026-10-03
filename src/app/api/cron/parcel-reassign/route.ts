export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { expireOffers } from '@/lib/parcels/assignment';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * POST /api/cron/parcel-reassign — expire stale assignment offers and
 * re-offer to the next-nearest agent (timeout reassignment).
 *
 * Auth: CRON_SECRET (or ADMIN_SECRET) Bearer — called by Vercel Cron daily
 * (Hobby limit). Never exposed to clients.
 */
export async function POST(request: NextRequest) {
  const presented = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const allowed = [process.env.CRON_SECRET, process.env.ADMIN_SECRET].filter(Boolean);
  if (allowed.length === 0 || !presented || !allowed.includes(presented)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  try {
    const out = await expireOffers();
    logger.info('parcel cron reassign', { extra: out });
    return NextResponse.json({ success: true, ...out });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cron failed.';
    logger.error('parcel cron reassign failed', { extra: { err: message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
