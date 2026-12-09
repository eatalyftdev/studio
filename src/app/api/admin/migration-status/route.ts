import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TABLES = [
  'users', 'roles', 'permissions', 'user_roles', 'role_permissions', 'user_sessions',
  'wallets', 'ledger_accounts', 'ledger_transactions', 'ledger_entries',
  'payment_intents', 'service_payment_links', 'outbox_events', 'boxo_webhook_events',
  'bus_ticket_settlements', 'audit_logs', 'schema_migrations',
];

export const GET = withAdminAuth(async (_request: NextRequest) => {
  // This diagnostic endpoint is for protected staging verification only.
  const configuredHost = (() => {
    try {
      return new URL(process.env.NEXT_PUBLIC_APP_URL || '').hostname.toLowerCase().replace(/^www\\./, '');
    } catch {
      return '';
    }
  })();
  // Next.js uses NODE_ENV=production for staging builds too. Hide this
  // diagnostic only on the real production hostname, not staging.eatalyft.cm.
  if (process.env.NODE_ENV === 'production' && configuredHost === 'eatalyft.cm') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  try {
    const present = await dbQuery<(RowDataPacket & { table_name: string })[]>(
      `SELECT TABLE_NAME AS table_name FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`,
    );
    const available = new Set(present.map((row) => row.table_name));
    const tables = await Promise.all(TABLES.map(async (name) => {
      if (!available.has(name)) return { name, count: -1, status: 'missing' };
      const rows = await dbQuery<(RowDataPacket & { n: string | number })[]>(
        `SELECT COUNT(*) AS n FROM \`${name}\``,
      );
      const count = Number(rows[0]?.n || 0);
      return { name, count, status: count === 0 ? 'empty' : 'populated' };
    }));
    const totalRows = tables.reduce((sum, table) => sum + (table.count > 0 ? table.count : 0), 0);

    return NextResponse.json({
      database: 'MariaDB',
      tables,
      summary: {
        totalTables: TABLES.length,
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
