/**
 * EataLyft — Server-side database clients.
 *
 * - getSupabaseAdmin()  : Supabase JS client (primary, uses Supabase credentials).
 * - getDbPool()         : Raw `pg` pool via SUPABASE_DB_URL (Supabase direct connection).
 * - query()             : Convenience wrapper for parameterised queries.
 * - withTransaction()   : Multi-statement atomic transactions.
 *
 * Do NOT import from client components.
 */

import { Pool, type PoolClient } from 'pg';

// Use Replit PostgreSQL (DATABASE_URL) with fallback to SUPABASE_DB_URL
const DB_URL = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '';

// ── Supabase JS admin client (optional — only when Supabase is configured) ──
export function getSupabaseAdmin() {
  const SUPABASE_URL          = process.env.NEXT_PUBLIC_SUPABASE_URL      || '';
  const SUPABASE_SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY     || '';
  const SUPABASE_ANON         = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const key = SUPABASE_SERVICE_ROLE || SUPABASE_ANON;
  if (!SUPABASE_URL || !key) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createClient } = require('@supabase/supabase-js');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ws = require('ws');
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: ws },
  });
}

// ── Raw pg pool (Replit PostgreSQL via DATABASE_URL) ─────────────────────────
let _pool: Pool | null = null;

export function getDbPool(): Pool | null {
  if (!DB_URL) return null;
  if (_pool) return _pool;
  _pool = new Pool({
    connectionString: DB_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  _pool.on('error', (err) => {
    console.error('[DB Pool] Unexpected error:', err.message);
  });
  return _pool;
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getDbPool();
  if (!pool) throw new Error('[DB] DATABASE_URL is not configured.');
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  if (!pool) throw new Error('[DB] DATABASE_URL is not configured.');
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
