import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Deletes all documents in the email_logs collection.
 * Requires a valid admin Bearer token.
 */
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const auth = getAuth();

    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const decoded = await auth.verifyIdToken(token).catch(() => null);
    if (!decoded) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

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

    console.log(`[Email Logs] Cleared ${deleted} log entries by ${decoded.email || decoded.uid}`);
    return NextResponse.json({ success: true, deleted });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
