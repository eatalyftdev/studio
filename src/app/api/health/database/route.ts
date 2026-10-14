import { NextResponse } from 'next/server';
import { checkDatabase } from '@/lib/health-checker';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { firestoreDatabaseId } from '@/lib/firebase/database-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/health/database — Supabase table check (legacy) PLUS a live
 * Firestore ping: reads a known document through the canonical server
 * accessor and reports ok | not_found | error with the database id.
 * A missing doc still proves the database is reachable and correctly
 * targeted; a throw (e.g. code 5 NOT_FOUND on the path) proves it is not.
 */
async function pingFirestore(): Promise<{ state: 'ok' | 'not_found' | 'error'; database: string; detail?: string }> {
  const database = firestoreDatabaseId();
  try {
    const db = getAdminFirestore();
    if (!db) return { state: 'error', database, detail: 'DB_OFFLINE' };
    const snap = await db.doc('system/content/homepage').get();
    return snap.exists ? { state: 'ok', database } : { state: 'not_found', database };
  } catch (err: any) {
    const code = (err as { code?: unknown }).code;
    return { state: 'error', database, detail: `code=${String(code ?? 'unknown')} ${(err as Error)?.message ?? ''}`.slice(0, 200) };
  }
}

export async function GET() {
  try {
    const result = await checkDatabase();
    const firestore = await pingFirestore();
    const healthy = result.status === 'up' && firestore.state !== 'error';
    const httpStatus = healthy ? 200 : 503;

    return NextResponse.json(
      {
        status: healthy ? 'healthy' : 'down',
        service: 'firebase_firestore',
        timestamp: new Date().toISOString(),
        latencyMs: result.latencyMs,
        ...(result.message ? { message: result.message } : {}),
        firestore,
      },
      {
        status: httpStatus,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'X-Health-Status': result.status,
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { status: 'down', service: 'firebase_firestore', timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
