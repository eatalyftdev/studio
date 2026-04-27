/**
 * @fileOverview EataLyft — Internal Fetch Helper
 *
 * Used by `/api/v1/*` Jarvis routes to call existing `/api/*` routes
 * server-to-server with the ADMIN_SECRET bypass + on-behalf-of header.
 * Keeps a single source of truth (no duplicated business logic) while still
 * letting the existing routes enforce their normal validation pipeline.
 */

import type { NextRequest } from 'next/server';

export function internalBaseUrl(req: NextRequest): string {
  if (process.env.INTERNAL_API_URL) return process.env.INTERNAL_API_URL;
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  const proto = req.headers.get('x-forwarded-proto') || 'http';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || `127.0.0.1:${process.env.PORT || 5000}`;
  return `${proto}://${host}`;
}

export interface InternalCallOptions {
  /** The Jarvis-resolved Eatalyft user id this call is acting on behalf of. */
  onBehalfOfUid: string;
  onBehalfOfRole?: 'user' | 'driver' | 'admin';
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON body (POST/PUT/PATCH only). */
  body?: unknown;
  /** Request timeout in ms. Default 15s. */
  timeoutMs?: number;
}

export interface InternalCallResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

/**
 * Calls an internal `/api/...` route from a `/api/v1/...` Jarvis route using
 * the ADMIN_SECRET bypass + on-behalf-of headers.
 *
 * Returns 503 if `ADMIN_SECRET` isn't configured (so we never silently fall
 * through to anonymous traffic).
 */
export async function callInternal<T = any>(
  req: NextRequest,
  path: string,
  opts: InternalCallOptions,
): Promise<InternalCallResult<T>> {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'ADMIN_SECRET not configured — Jarvis-mode forwarding disabled',
    };
  }
  const url = `${internalBaseUrl(req).replace(/\/+$/, '')}${path}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    'x-on-behalf-of-uid': opts.onBehalfOfUid,
    'x-on-behalf-of-role': opts.onBehalfOfRole || 'user',
    'x-jarvis-forward': '1',
  };
  const method = opts.method || 'GET';
  const init: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
  };
  if (opts.body !== undefined && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  try {
    const res = await fetch(url, init);
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
