/**
 * EataLyft — Server-side PostgreSQL client (Replit native DB).
 *
 * - getDbPool()  : Raw `pg` connection pool via DATABASE_URL (Replit PostgreSQL).
 * - query()      : Convenience wrapper for parameterised queries.
 * - withTransaction() : Multi-statement atomic transactions.
 *
 * getSupabaseAdmin() is kept as a no-op stub so existing imports don't break.
 * The Supabase JS client is no longer used — all DB access goes through pg directly.
 *
 * Do NOT import from client components.
 */

import { Pool, type PoolClient } from 'pg';

const DB_URL = process.env.DATABASE_URL || '';

let _pool: Pool | null = null;

export function getDbPool(): Pool | null {
  if (!DB_URL) return null;
  if (!_pool) {
    _pool = new Pool({
      connectionString: DB_URL,
      ssl: process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    _pool.on('error', (err) => {
      console.error('[DB Pool] Unexpected error:', err.message);
    });
  }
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

export function getSupabaseAdmin(): null {
  return null;
}
