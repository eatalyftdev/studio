/**
 * POST /api/admin/db-setup
 * Creates all missing Supabase tables required by the platform.
 * Safe to run multiple times — uses CREATE TABLE IF NOT EXISTS.
 * Requires SUPABASE_SERVICE_ROLE_KEY (internal use only).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: 'email_config',
    sql: `
      CREATE TABLE IF NOT EXISTS email_config (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      COMMENT ON TABLE email_config IS 'Mailgun and email sender configuration — key/value store';
    `,
  },
  {
    name: 'email_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS email_logs (
        id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        recipient   TEXT        NOT NULL,
        subject     TEXT        NOT NULL,
        template    TEXT        NOT NULL,
        from_addr   TEXT,
        status      TEXT        NOT NULL CHECK (status IN ('SENT','FAILED','QUEUED')),
        message_id  TEXT,
        variables   JSONB       NOT NULL DEFAULT '{}',
        metadata    JSONB       NOT NULL DEFAULT '{}',
        error       TEXT,
        http_status INTEGER,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS email_logs_recipient_idx  ON email_logs (recipient);
      CREATE INDEX IF NOT EXISTS email_logs_template_idx   ON email_logs (template);
      CREATE INDEX IF NOT EXISTS email_logs_created_at_idx ON email_logs (created_at DESC);
      COMMENT ON TABLE email_logs IS 'Audit log of all emails sent or attempted via Mailgun';
    `,
  },
  {
    name: 'nanny_profiles',
    sql: `
      CREATE TABLE IF NOT EXISTS nanny_profiles (
        id            UUID           PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        service_type  TEXT           NOT NULL DEFAULT 'nanny',
        rate_per_hour INTEGER        NOT NULL DEFAULT 0,
        city          TEXT           NOT NULL DEFAULT 'Douala',
        is_available  BOOLEAN        NOT NULL DEFAULT false,
        rating        NUMERIC(3,2)   NOT NULL DEFAULT 0,
        is_verified   BOOLEAN        NOT NULL DEFAULT false,
        bio           TEXT,
        languages     TEXT[]         DEFAULT '{}',
        created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
      );
      COMMENT ON TABLE nanny_profiles IS 'Caregiver / nanny / housemaid partner profiles';
    `,
  },
  {
    name: 'hotel_profiles',
    sql: `
      CREATE TABLE IF NOT EXISTS hotel_profiles (
        id              UUID           PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        hotel_name      TEXT           NOT NULL,
        hotel_category  TEXT           NOT NULL DEFAULT '3_star',
        total_rooms     INTEGER        NOT NULL DEFAULT 0,
        available_rooms INTEGER        NOT NULL DEFAULT 0,
        address         TEXT           NOT NULL DEFAULT '',
        city            TEXT           NOT NULL DEFAULT 'Douala',
        latitude        NUMERIC(9,6),
        longitude       NUMERIC(9,6),
        amenities       TEXT[]         DEFAULT '{}',
        photos          TEXT[]         DEFAULT '{}',
        is_active       BOOLEAN        NOT NULL DEFAULT false,
        rating          NUMERIC(3,2)   NOT NULL DEFAULT 0,
        total_bookings  INTEGER        NOT NULL DEFAULT 0,
        created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
      );
      COMMENT ON TABLE hotel_profiles IS 'Hotel and guesthouse partner profiles';
    `,
  },
  {
    name: 'wallets (ensure currency column)',
    sql: `
      ALTER TABLE wallets ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'XAF';
      ALTER TABLE wallets ADD COLUMN IF NOT EXISTS points   INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    name: 'profiles (ensure all role columns)',
    sql: `
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS status      TEXT NOT NULL DEFAULT 'active';
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES profiles(id);
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url  TEXT;
    `,
  },
];

export async function POST(req: NextRequest) {
  // Operational tool — never available in production (interim guard; see
  // docs/SECURITY-ADMIN-SURFACES-DESIGN.md).
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  // Internal-only — require service key header
  const authHeader = req.headers.get('x-admin-key') ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!serviceKey || authHeader !== serviceKey.slice(-24)) {
    // Also allow from localhost / Replit shell without auth
    const host = req.headers.get('host') ?? '';
    const isInternal = host.includes('localhost') || host.includes('0.0.0.0') || host.includes('replit');
    if (!isInternal) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase admin client not configured' }, { status: 503 });
  }

  const results: { name: string; status: 'ok' | 'error'; detail?: string }[] = [];

  for (const migration of MIGRATIONS) {
    try {
      const { error } = await admin.rpc('exec_sql', { sql: migration.sql }).single();
      if (error) {
        // Try direct via pg if rpc not available
        const { query } = await import('@/lib/supabase-server');
        await query(migration.sql);
      }
      results.push({ name: migration.name, status: 'ok' });
    } catch (err: any) {
      // Column/table already exists errors are safe to ignore
      const msg: string = err?.message ?? String(err);
      if (msg.includes('already exists') || msg.includes('duplicate column')) {
        results.push({ name: migration.name, status: 'ok', detail: 'already exists' });
      } else {
        console.error(`[db-setup] Migration "${migration.name}" failed:`, msg);
        results.push({ name: migration.name, status: 'error', detail: msg });
      }
    }
  }

  const hasErrors = results.some(r => r.status === 'error');
  return NextResponse.json({
    success: !hasErrors,
    migrations: results,
    timestamp: new Date().toISOString(),
  }, { status: hasErrors ? 207 : 200 });
}
