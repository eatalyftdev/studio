/**
 * EataLyft — Server-side Supabase + raw PostgreSQL clients.
 *
 * - getSupabaseAdmin()  : Supabase JS client with anon key (server components / route handlers).
 *                         Uses the `ws` package as WebSocket transport for Node 20 compatibility.
 * - getDbPool()         : Raw `pg` connection pool via SUPABASE_DB_URL for direct SQL queries.
 *
 * Neither of these should be imported into client components.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL       || '';
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY  || '';
const DB_URL        = process.env.SUPABASE_DB_URL                 || '';

// ── Supabase JS (server singleton) ──────────────────────────────────────────

let _adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  if (_adminClient) return _adminClient;

  // On Node 20 the global WebSocket is unavailable — supply `ws` as transport.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ws = require('ws');
  _adminClient = createClient(SUPABASE_URL, SUPABASE_ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: ws },
  });
  return _adminClient;
}

// ── Raw pg pool (direct SQL) ─────────────────────────────────────────────────

import { Pool, type PoolClient } from 'pg';

let _pool: Pool | null = null;

export function getDbPool(): Pool | null {
  if (!DB_URL) return null;
  if (!_pool) {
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
  }
  return _pool;
}

/**
 * Convenience wrapper — runs a parameterised query and returns rows.
 * Usage: const rows = await query('SELECT * FROM users WHERE id = $1', [uid]);
 */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getDbPool();
  if (!pool) throw new Error('[Supabase] SUPABASE_DB_URL is not configured.');
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

/**
 * Runs multiple statements inside a single transaction.
 * Rolls back automatically if any statement throws.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  if (!pool) throw new Error('[Supabase] SUPABASE_DB_URL is not configured.');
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
