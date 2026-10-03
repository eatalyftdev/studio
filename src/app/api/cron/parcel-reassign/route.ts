export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { expireOffers } from '@/lib/parcels/assignment';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * POST|GET /api/cron/parcel-reassign — expire stale assignment offers and
 * re-offer to the next-nearest agent (timeout reassignment).
 *
 * Auth: CRON_SECRET (or ADMIN_SECRET) Bearer — called by Vercel Cron daily
 * (Hobby limit). Never exposed to clients.
 *
 * Vercel Cron invokes the configured path with an HTTP **GET** request
 * (docs: vercel.com/docs/cron-jobs "How cron jobs work"), so GET must exist or
 * the schedule 405s and silently never runs. POST is kept for manual reruns.
 */
function isAuthorised(request: NextRequest): boolean {
  const presented = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const allowed = [process.env.CRON_SECRET, process.env.ADMIN_SECRET].filter(Boolean);
  // Fail closed: no configured secret, no header, or a wrong secret all reject.
  return allowed.length > 0 && presented.length > 0 && allowed.includes(presented);
}

async function handle(request: NextRequest): Promise<NextResponse> {
  if (!isAuthorised(request)) {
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

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
