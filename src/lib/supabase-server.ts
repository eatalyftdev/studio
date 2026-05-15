/**
 * EataLyft — Server-side PostgreSQL client (Replit PostgreSQL).
 *
 * - getDbPool()         : Raw `pg` pool via DATABASE_URL (Replit's provisioned DB).
 * - query()             : Convenience wrapper for parameterised queries.
 * - withTransaction()   : Multi-statement atomic transactions.
 * - getSupabaseAdmin()  : Returns null (Supabase removed; kept for compat with call sites).
 *
 * Do NOT import from client components.
 */

import { Pool, type PoolClient } from 'pg';

const DB_URL = process.env.DATABASE_URL || '';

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
    console.error('[PG Pool] Unexpected error:', err.message);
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

export function getSupabaseAdmin(): null {
  return null;
}

export const isSupabaseDbConfigured = Boolean(DB_URL);
