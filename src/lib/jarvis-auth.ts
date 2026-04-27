/**
 * @fileOverview Jarvis → Eatalyft Auth Guard
 *
 * Every `/api/ai/*` endpoint is locked behind a shared bearer key
 * (`EATALYFT_API_KEY`) so only the trusted Jarvis service can call them.
 * Returns 401 on missing/invalid key, 503 if the key isn't configured server-
 * side (so we never silently allow anonymous traffic).
 */

import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';

export interface JarvisAuthOk {
  ok: true;
}
export interface JarvisAuthFail {
  ok: false;
  response: NextResponse;
}

export type JarvisAuthResult = JarvisAuthOk | JarvisAuthFail;

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Validates the `Authorization: Bearer <EATALYFT_API_KEY>` header.
 * Use at the top of any /api/ai/* route handler.
 */
export function requireJarvisKey(req: NextRequest): JarvisAuthResult {
  const expected = process.env.EATALYFT_API_KEY || '';
  if (!expected) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'EATALYFT_API_KEY not configured on server' },
        { status: 503 },
      ),
    };
  }
  const header = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/.exec(header.trim());
  if (!match) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Missing Bearer token' },
        { status: 401 },
      ),
    };
  }
  if (!safeEqual(match[1], expected)) {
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
