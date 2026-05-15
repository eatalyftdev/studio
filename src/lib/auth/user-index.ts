/**
 * @fileOverview EataLyft — User Index (PostgreSQL)
 *
 * Maps email/phone → uid + role using the profiles table in Replit PostgreSQL.
 * Replaces the previous Firestore user_index collection.
 */

import { query } from '@/lib/supabase-server';
import type { UserIndexDoc, UserRole } from './types';

// ─── Write ────────────────────────────────────────────────────────────────────

/** Upsert an entry in the user index (called on signup). */
export async function upsertUserIndex(doc: UserIndexDoc): Promise<void> {
  await query(
    `INSERT INTO public.profiles (id, email, role, status)
     VALUES ($1, $2, $3::user_role, 'active')
     ON CONFLICT (id) DO UPDATE SET email = $2, role = $3::user_role, updated_at = NOW()`,
    [doc.uid, doc.email.toLowerCase().trim(), doc.role]
  );
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Look up a user by email. Returns null if not found. */
export async function findByEmail(email: string): Promise<UserIndexDoc | null> {
  const rows = await query<{ id: string; role: string; email: string; phone: string | null }>(
    `SELECT id, role, email, phone FROM public.profiles WHERE email = $1 LIMIT 1`,
    [email.toLowerCase().trim()]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return { uid: r.id, role: r.role as UserRole, email: r.email, phone: r.phone ?? undefined };
}

/** Look up a user by phone. Returns null if not found. */
export async function findByPhone(phone: string): Promise<UserIndexDoc | null> {
  const rows = await query<{ id: string; role: string; email: string; phone: string | null }>(
    `SELECT id, role, email, phone FROM public.profiles WHERE phone = $1 LIMIT 1`,
    [phone.trim()]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return { uid: r.id, role: r.role as UserRole, email: r.email, phone: r.phone ?? undefined };
}

/** Look up by email, scoped to a specific role (prevents cross-role collisions). */
export async function findByEmailAndRole(email: string, role: UserRole): Promise<UserIndexDoc | null> {
  const rows = await query<{ id: string; role: string; email: string; phone: string | null }>(
    `SELECT id, role, email, phone FROM public.profiles WHERE email = $1 AND role = $2::user_role LIMIT 1`,
    [email.toLowerCase().trim(), role]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return { uid: r.id, role: r.role as UserRole, email: r.email, phone: r.phone ?? undefined };
}

/** Check if an email is already taken (any role). */
export async function emailExists(email: string): Promise<boolean> {
  const rows = await query<{ cnt: string }>(
    `SELECT COUNT(*)::int AS cnt FROM public.profiles WHERE email = $1`,
    [email.toLowerCase().trim()]
  );
  return parseInt(rows[0]?.cnt ?? '0') > 0;
}

/** Check if a phone is already taken. */
export async function phoneExists(phone: string): Promise<boolean> {
  const rows = await query<{ cnt: string }>(
    `SELECT COUNT(*)::int AS cnt FROM public.profiles WHERE phone = $1`,
    [phone.trim()]
  );
  return parseInt(rows[0]?.cnt ?? '0') > 0;
}

/** Remove an entry from the user index (e.g. account deletion). */
export async function removeUserIndex(uid: string): Promise<void> {
  await query(`DELETE FROM public.profiles WHERE id = $1`, [uid]);
}
