/**
 * @fileOverview EataLyft — PostgreSQL Session Store
 *
 * Manages auth_sessions rows in Replit's PostgreSQL database.
 * Replaces the previous Firestore-based session store.
 *
 * Schema: see auth_sessions table in scripts/init-db.sql
 */

import { v4 as uuidv4 } from 'uuid';
import { query } from '@/lib/supabase-server';
import type { SessionDoc, UserRole } from './types';
import { REFRESH_TTL } from './types';

// ─── Create ───────────────────────────────────────────────────────────────────

export interface CreateSessionOpts {
  uid: string;
  role: UserRole;
  refreshToken: string;
  ipAddress?: string;
  deviceInfo?: string;
}

/** Persist a new session document and return the sessionId. */
export async function createSession(opts: CreateSessionOpts): Promise<string> {
  const sessionId = uuidv4();
  const expiresAt = Math.floor(Date.now() / 1000) + REFRESH_TTL;
  const expiresAtDate = new Date(expiresAt * 1000).toISOString();

  await query(
    `INSERT INTO public.auth_sessions (id, user_id, device_info, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionId, opts.uid, opts.deviceInfo ?? null, opts.ipAddress ?? null, expiresAtDate]
  );

  return sessionId;
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Fetch a session by ID. Returns null if not found. */
export async function getSession(sessionId: string): Promise<SessionDoc | null> {
  const rows = await query<{
    id: string;
    user_id: string;
    device_info: string | null;
    ip_address: string | null;
    created_at: Date;
    expires_at: Date | null;
    revoked_at: Date | null;
  }>(
    `SELECT id, user_id, device_info, ip_address, created_at, expires_at, revoked_at
       FROM public.auth_sessions WHERE id = $1`,
    [sessionId]
  );

  if (!rows.length) return null;
  const row = rows[0];

  return {
    sessionId: row.id,
    uid: row.user_id,
    role: 'customer' as UserRole,
    refreshToken: '',
    expiresAt: row.expires_at ? Math.floor(new Date(row.expires_at).getTime() / 1000) : 0,
    createdAt: row.created_at,
    ipAddress: row.ip_address ?? undefined,
    deviceInfo: row.device_info ?? undefined,
    revoked: !!row.revoked_at,
  };
}

// ─── Validate ─────────────────────────────────────────────────────────────────

/** Return the session only if it is valid (not revoked, not expired). */
export async function validateSession(sessionId: string): Promise<SessionDoc | null> {
  const rows = await query<{
    id: string;
    user_id: string;
    expires_at: Date | null;
    revoked_at: Date | null;
  }>(
    `SELECT id, user_id, expires_at, revoked_at
       FROM public.auth_sessions WHERE id = $1`,
    [sessionId]
  );

  if (!rows.length) return null;
  const row = rows[0];

  if (row.revoked_at) return null;

  const expiresAt = row.expires_at ? Math.floor(new Date(row.expires_at).getTime() / 1000) : 0;
  if (Math.floor(Date.now() / 1000) > expiresAt) return null;

  return {
    sessionId: row.id,
    uid: row.user_id,
    role: 'customer' as UserRole,
    refreshToken: '',
    expiresAt,
    createdAt: null,
    revoked: false,
  };
}

// ─── Rotate Refresh Token ─────────────────────────────────────────────────────

/** Extend the session expiry on a valid session (token rotation). */
export async function rotateRefreshToken(sessionId: string, _newRefreshToken: string): Promise<void> {
  const newExpiresAt = new Date((Math.floor(Date.now() / 1000) + REFRESH_TTL) * 1000).toISOString();
  await query(
    `UPDATE public.auth_sessions SET expires_at = $1 WHERE id = $2`,
    [newExpiresAt, sessionId]
  );
}

// ─── Revoke ───────────────────────────────────────────────────────────────────

/** Soft-delete a session (logout). */
export async function revokeSession(sessionId: string): Promise<void> {
  await query(
    `UPDATE public.auth_sessions SET revoked_at = NOW() WHERE id = $1`,
    [sessionId]
  );
}

/** Revoke ALL active sessions for a user (force re-login on all devices). */
export async function revokeAllSessions(uid: string): Promise<void> {
  await query(
    `UPDATE public.auth_sessions SET revoked_at = NOW()
       WHERE user_id = $1 AND revoked_at IS NULL`,
    [uid]
  );
}
