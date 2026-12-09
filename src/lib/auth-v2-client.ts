/**
 * Bearer-token API client for native/service clients. Web browser authentication
 * uses the HTTP-only MariaDB session cookie issued by /api/auth/session.
 * Both transports resolve identity and roles from Firebase + MariaDB.
 */
/**
 * @fileOverview EataLyft — v2 Auth Client Utilities
 *
 * Manages JWT access/refresh token storage, retrieval, and auto-refresh
 * in the browser. All tokens are stored in localStorage with the `eal_` prefix.
 * Works in parallel with Firebase Auth — additive, not a replacement.
 */

import type { UserRole } from './auth/types';

const KEYS = {
  accessToken:  'eal_access_token',
  refreshToken: 'eal_refresh_token',
  expiresAt:    'eal_token_expires',
  role:         'eal_user_role',
  uid:          'eal_user_uid',
} as const;

const REFRESH_BUFFER_MS = 60_000;

export interface StoredTokens {
  accessToken:  string;
  refreshToken: string;
  expiresAt:    number;
  role:         UserRole;
  uid:          string;
}

export function storeV2Tokens(
  accessToken:  string,
  refreshToken: string,
  expiresIn:    number,
  role:         UserRole,
  uid:          string,
): void {
  if (typeof window === 'undefined') return;
  const expiresAt = Date.now() + expiresIn * 1000;
  localStorage.setItem(KEYS.accessToken,  accessToken);
  localStorage.setItem(KEYS.refreshToken, refreshToken);
  localStorage.setItem(KEYS.expiresAt,    String(expiresAt));
  localStorage.setItem(KEYS.role,         role);
  localStorage.setItem(KEYS.uid,          uid);
}

export function getStoredV2Tokens(): StoredTokens | null {
  if (typeof window === 'undefined') return null;
  const accessToken  = localStorage.getItem(KEYS.accessToken);
  const refreshToken = localStorage.getItem(KEYS.refreshToken);
  const expiresAtStr = localStorage.getItem(KEYS.expiresAt);
  const role         = localStorage.getItem(KEYS.role) as UserRole | null;
  const uid          = localStorage.getItem(KEYS.uid);
  if (!accessToken || !refreshToken || !expiresAtStr || !role || !uid) return null;
  return { accessToken, refreshToken, expiresAt: Number(expiresAtStr), role, uid };
}

export function clearV2Tokens(): void {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
}

export function isV2TokenValid(tokens: StoredTokens): boolean {
  return tokens.expiresAt - REFRESH_BUFFER_MS > Date.now();
}

export async function refreshV2Tokens(): Promise<string | null> {
  const tokens = getStoredV2Tokens();
  if (!tokens) return null;
  try {
    const res = await fetch('/api/v2/auth/refresh', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (!res.ok) { clearV2Tokens(); return null; }
    const data = await res.json();
    if (!data.accessToken || !data.refreshToken) { clearV2Tokens(); return null; }
    storeV2Tokens(
      data.accessToken,
      data.refreshToken,
      data.expiresIn ?? 3600,
      data.role      ?? tokens.role,
      data.uid       ?? tokens.uid,
    );
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function getValidV2AccessToken(): Promise<string | null> {
  const tokens = getStoredV2Tokens();
  if (!tokens) return null;
  if (isV2TokenValid(tokens)) return tokens.accessToken;
  return refreshV2Tokens();
}

export async function loginV2(
  email:    string,
  password: string,
  role?:    UserRole,
): Promise<{ success: true; role: UserRole; uid: string } | { success: false; error: string }> {
  try {
    const res = await fetch('/api/v2/auth/login', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ email, password, ...(role ? { role } : {}) }),
    });
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.message || 'Login failed.' };
    storeV2Tokens(data.accessToken, data.refreshToken, data.expiresIn, data.role, data.uid);
    return { success: true, role: data.role, uid: data.uid };
  } catch {
    return { success: false, error: 'Network error. Please try again.' };
  }
}

export async function logoutV2(): Promise<void> {
  try {
    const token = await getValidV2AccessToken();
    if (token) {
      await fetch('/api/v2/auth/logout', {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch { } finally {
    clearV2Tokens();
  }
}
