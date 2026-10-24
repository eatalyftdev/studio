/**
 * @fileOverview Shared helpers for the Boxo host-app endpoints.
 *
 * These endpoints are the "Create order payment URL" and "Get order payment
 * status URL" registered in the Boxo dashboard. Per Boxo docs, order-level
 * failures are reported inside a 200 body via `error_code`; only auth/
 * configuration failures use a non-200 status.
 */
import { NextRequest, NextResponse } from 'next/server';
import { BoxoError, verifyBoxoPlatformAuth, type BoxoCallerIdentity } from '@/lib/boxo';

/** Coarse length cap: Boxo payloads are small; reject obvious abuse early. */
const MAX_BODY_BYTES = 64 * 1024;

export async function readJsonBody(request: NextRequest): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error_code: 'PAYLOAD_TOO_LARGE' }, { status: 413 }) };
  }
  if (!raw) return { ok: true, data: {} };
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, response: NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 }) };
  }
}

/**
 * Authenticate a platform → host call. Returns either the verified caller or a
 * ready-to-send error response. Boxo may send `x-user-id` (or `x-userid`).
 */
export function authenticatePlatform(
  request: NextRequest,
): { ok: true; caller: BoxoCallerIdentity } | { ok: false; response: NextResponse } {
  try {
    const header = request.headers.get('authorization');
    const userId = request.headers.get('x-user-id') ?? request.headers.get('x-userid');
    const caller = verifyBoxoPlatformAuth(header, userId);
    return { ok: true, caller };
  } catch (err) {
    return { ok: false, response: boxoErrorResponse(err) };
  }
}

export function boxoErrorResponse(err: unknown): NextResponse {
  if (err instanceof BoxoError) {
    return NextResponse.json({ error_code: err.code }, { status: err.status });
  }
  return NextResponse.json({ error_code: 'INTERNAL_ERROR' }, { status: 500 });
}
