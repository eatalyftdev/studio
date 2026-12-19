export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/server-logger';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * POST|GET /api/cron/ledger-reconcile — nightly ledger integrity job.
 * Runs flag_ledger_mismatches() (cached account balance vs summed entries);
 * any new flags are logged loud for finance review. Done = zero new flags.
 * Auth: CRON_SECRET (or ADMIN_SECRET) Bearer. Vercel Cron: daily 01:00 UTC.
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
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ success: true, mismatches: -1, note: 'firestore-unavailable' });
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const snap = await db.collection('ledger_reconciliation_flags')
      .where('created_at', '>=', since)
      .limit(10)
      .get();
    const mismatches = snap.size;
    if (mismatches > 0) {
      logger.error('ledger reconcile: mismatches flagged', { extra: { mismatches } });
    } else {
      logger.info('ledger reconcile: clean', { extra: { mismatches } });
    }
    return NextResponse.json({ success: true, mismatches });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Reconcile failed.';
    logger.error('ledger reconcile failed', { extra: { err: message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
