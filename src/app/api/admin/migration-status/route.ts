import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTIONS = [
  'users', 'roles', 'permissions', 'wallets', 'transactions', 'ledger_entries',
  'payment_intents', 'service_payment_links', 'outbox_events', 'boxo_webhook_events',
  'bus_ticket_settlements', 'admin_audit_logs', 'kyc_sessions', 'settings',
];

export const GET = withAdminAuth(async (_request: NextRequest) => {
  // This diagnostic endpoint is for protected staging verification only.
  const configuredHost = (() => {
    try {
      return new URL(process.env.NEXT_PUBLIC_APP_URL || '').hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  })();
  if (process.env.NODE_ENV === 'production' && configuredHost === 'eatalyft.cm') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const tables = await Promise.all(COLLECTIONS.map(async (name) => {
      try {
        const snap = await db.collection(name).limit(1).get().catch(() => null);
        const countSnap = await db.collection(name).count().get().catch(() => null);
        const count = countSnap?.data()?.count ?? 0;
        const present = snap ? 'populated' : 'empty';
        return { name, count, status: count === 0 ? 'empty' : present };
      } catch {
        return { name, count: -1, status: 'missing' };
      }
    }));

    const totalRows = tables.reduce((sum, table) => sum + (table.count > 0 ? table.count : 0), 0);

    return NextResponse.json({
      database: 'Firestore',
      tables,
      summary: {
        totalTables: COLLECTIONS.length,
        present: tables.filter((table) => table.status !== 'missing').length,
        missing: tables.filter((table) => table.status === 'missing').length,
        populated: tables.filter((table) => table.status === 'populated').length,
        empty: tables.filter((table) => table.status === 'empty').length,
        totalRows,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[admin/migration-status]', error);
    return NextResponse.json({ error: 'DATABASE_STATUS_UNAVAILABLE' }, { status: 503 });
  }
}, 'transactions');
