import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { requireAdmin } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Deletes all documents in the email_logs collection.
 * Requires a valid admin Bearer token.
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });

  try {
    const snapshot = await db.collection('email_logs').get();
    if (snapshot.empty) return NextResponse.json({ success: true, deleted: 0 });

    const BATCH_SIZE = 400;
    const docs = snapshot.docs;
    let deleted = 0;

    for (let i = 0; i < docs.length; i += BATCH_SIZE) {
      const batch = db.batch();
      docs.slice(i, i + BATCH_SIZE).forEach(doc => batch.delete(doc.ref));
      await batch.commit();
      deleted += Math.min(BATCH_SIZE, docs.length - i);
    }

    logger.info('[Email Logs] Cleared log entries', { route: '/api/admin/clear-email-logs', extra: { deleted, by: authResult.uid } });
    return NextResponse.json({ success: true, deleted });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
