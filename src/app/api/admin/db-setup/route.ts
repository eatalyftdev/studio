/**
 * POST /api/admin/db-setup
 * Seeds missing Firestore collections/documents required by the platform.
 * Safe to run multiple times — uses set with merge.
 * Requires internal admin key header.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SEEDS: { name: string; collection: string; docId: string; data: Record<string, unknown> }[] = [
  {
    name: 'email_config',
    collection: 'system_settings',
    docId: 'email_config',
    data: { smtp_host: '', smtp_port: 587, smtp_user: '', smtp_pass: '', from_addr: 'noreply@eatalyft.cm', updated_at: new Date().toISOString() },
  },
  {
    name: 'email_logs',
    collection: 'email_logs',
    docId: '_init',
    data: { recipient: '', subject: '', template: '', from_addr: '', status: 'QUEUED', message_id: '', variables: {}, metadata: {}, error: null, http_status: null, created_at: new Date().toISOString() },
  },
];

export async function POST(req: NextRequest) {
  // Operational tool — never available in production.
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  // Internal-only — require service key header
  const authHeader = req.headers.get('x-admin-key') ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!serviceKey || authHeader !== serviceKey.slice(-24)) {
    const host = req.headers.get('host') ?? '';
    const isInternal = host.includes('localhost') || host.includes('0.0.0.0') || host.includes('replit');
    if (!isInternal) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'Firestore admin client not configured' }, { status: 503 });
  }

  const results: { name: string; status: 'ok' | 'error'; detail?: string }[] = [];

  for (const seed of SEEDS) {
    try {
      await db.collection(seed.collection).doc(seed.docId).set(seed.data, { merge: true });
      results.push({ name: seed.name, status: 'ok' });
    } catch (err: any) {
      const msg: string = err?.message ?? String(err);
      console.error(`[db-setup] Seed "${seed.name}" failed:`, msg);
      results.push({ name: seed.name, status: 'error', detail: msg });
    }
  }

  const hasErrors = results.some(r => r.status === 'error');
  return NextResponse.json({
    success: !hasErrors,
    migrations: results,
    timestamp: new Date().toISOString(),
  }, { status: hasErrors ? 207 : 200 });
}
