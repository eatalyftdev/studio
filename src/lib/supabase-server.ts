/**
 * EataLyft — Server-side Supabase + raw PostgreSQL clients.
 *
 * - getSupabaseAdmin()  : Supabase JS client with service-role key (server only).
 * - getDbPool()         : Raw `pg` pool via SUPABASE_DB_URL for direct SQL.
 * - query()             : Convenience wrapper for parameterised queries.
 * - withTransaction()   : Multi-statement atomic transactions.
 *
 * Do NOT import from client components.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Pool, type PoolClient } from 'pg';

const SUPABASE_URL          = process.env.NEXT_PUBLIC_SUPABASE_URL       || '';
const SUPABASE_SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY      || '';
const SUPABASE_ANON         = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY  || '';
const DB_URL                = process.env.SUPABASE_DB_URL                 || '';

// ── Supabase JS admin client (service role) ──────────────────────────────────
let _adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  const key = SUPABASE_SERVICE_ROLE || SUPABASE_ANON;
  if (!SUPABASE_URL || !key) return null;
  if (_adminClient) return _adminClient;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ws = require('ws');
  _adminClient = createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: ws },
  });
  return _adminClient;
}

// ── Raw pg pool (direct SQL via SUPABASE_DB_URL) ─────────────────────────────
let _pool: Pool | null = null;

export function getDbPool(): Pool | null {
  if (!DB_URL) return null;
  if (_pool) return _pool;
  _pool = new Pool({
    connectionString: DB_URL,
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  _pool.on('error', (err) => {
    console.error('[Supabase PG Pool] Unexpected error:', err.message);
  });
  return _pool;
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getDbPool();
  if (!pool) throw new Error('[DB] SUPABASE_DB_URL is not configured.');
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  if (!pool) throw new Error('[DB] SUPABASE_DB_URL is not configured.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export const isSupabaseDbConfigured = Boolean(DB_URL);
