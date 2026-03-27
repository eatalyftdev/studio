/**
 * EataLyft External API Configuration
 * Central registry for all Railway microservice URLs.
 * Configure these in your .env.local or Vercel/Replit environment variables.
 */

export const RIDE_API_URL   = process.env.RIDE_API_URL   || '';
export const PARCEL_API_URL = process.env.PARCEL_API_URL || '';
export const FOOD_API_URL   = process.env.FOOD_API_URL   || '';

export const API_TIMEOUT_MS = 12000;

/**
 * Proxy a request to a Railway microservice.
 * Passes through the Authorization header and body.
 * Returns null if the upstream is unavailable or unconfigured (caller should fallback).
 */
export async function proxyToService(
  url: string,
  method: 'GET' | 'POST',
  authHeader: string | null,
  body?: object
): Promise<Response | null> {
  if (!url) {
    console.warn('[API Proxy] Service URL not configured — set the relevant env var.');
    return null;
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'EataLyft-Core/1.0',
    };
    if (authHeader) headers['Authorization'] = authHeader;

    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });

    return res;
  } catch (err: any) {
    console.warn(`[API Proxy] Upstream unreachable: ${url} — ${err.message}`);
    return null;
  }
}
