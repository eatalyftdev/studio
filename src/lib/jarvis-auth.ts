/**
 * @fileOverview Jarvis → Eatalyft Auth Guard
 *
 * Every `/api/ai/*` and `/api/v1/*` endpoint is locked behind a shared bearer
 * key so only the trusted Jarvis service can call them.
 *
 * The same shared secret is referenced by two names:
 *   - On the Jarvis (Python) side it's `JARVIS_SERVICE_KEY`
 *   - On the Eatalyft (Next.js) side it's `EATALYFT_API_KEY`
 * We accept either name on the server so both teams can use their own
 * convention without having to rename their env vars.
 *
 * Returns 401 on missing/invalid key, 503 if the key isn't configured server-
 * side (so we never silently allow anonymous traffic).
 */

import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { logJarvisEvent } from '@/lib/jarvis-logger';

export interface JarvisAuthOk {
  ok: true;
}
export interface JarvisAuthFail {
  ok: false;
  response: NextResponse;
}

export type JarvisAuthResult = JarvisAuthOk | JarvisAuthFail;

export interface JarvisContext {
  /** Bearer-validated. */
  authenticated: true;
  /** From `X-User-Id` header (Bridge sets this after phone-lookup). */
  userId: string | null;
  /** From `X-User-Role` header — `user` | `driver` | `admin`. */
  role: 'user' | 'driver' | 'admin' | null;
  /** From `X-Service` header — sanity check. */
  service: string | null;
}

function jarvisKey(): string {
  return process.env.JARVIS_SERVICE_KEY || process.env.EATALYFT_API_KEY || '';
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Validates the `Authorization: Bearer <JARVIS_SERVICE_KEY>` header.
 * Use at the top of any /api/ai/* or /api/v1/* route handler.
 */
export function requireJarvisKey(req: NextRequest): JarvisAuthResult {
  const route = req.nextUrl?.pathname;
  const expected = jarvisKey();
  if (!expected) {
    void logJarvisEvent({ kind: 'auth', level: 'error', message: 'service key not configured', route });
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'JARVIS_SERVICE_KEY (a.k.a. EATALYFT_API_KEY) not configured on server' },
        { status: 503 },
      ),
    };
  }
  const header = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/.exec(header.trim());
  if (!match) {
    void logJarvisEvent({ kind: 'auth', level: 'warn', message: 'missing Bearer token', route });
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Missing Bearer token' },
        { status: 401 },
      ),
    };
  }
  if (!safeEqual(match[1], expected)) {
    void logJarvisEvent({ kind: 'auth', level: 'warn', message: 'invalid Bearer token', route });
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Invalid Bearer token' },
        { status: 401 },
      ),
    };
  }
  return { ok: true };
}

/** Extract Jarvis-side context (user_id, role, service) propagated by the Bridge. */
export function extractJarvisContext(req: NextRequest): JarvisContext {
  const role = (req.headers.get('x-user-role') || '').toLowerCase();
  return {
    authenticated: true,
    userId: req.headers.get('x-user-id') || null,
    role: role === 'admin' || role === 'driver' || role === 'user' ? role : null,
    service: req.headers.get('x-service') || null,
  };
}

/**
 * Convenience wrapper: validate Bearer + return the propagated context, or a
 * 401/503 response. Use:
 *   const auth = guardJarvisRequest(req);
 *   if ('response' in auth) return auth.response;
 *   const { userId, role } = auth;
 */
export function guardJarvisRequest(
  req: NextRequest,
): JarvisContext | { response: NextResponse } {
  const r = requireJarvisKey(req);
  if (!r.ok) return { response: r.response };
  return extractJarvisContext(req);
}
