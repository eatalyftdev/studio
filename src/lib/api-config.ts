/**
 * EataLyft External API Configuration
 * Central registry for all microservice base URLs.
 *
 * Canonical server-only variable names:
 *   RIDE_API_URL   — Rides microservice base URL
 *   FOOD_API_URL   — Food microservice base URL
 *   PARCEL_API_URL — Parcel/logistics microservice base URL
 */

export const RIDE_API_URL = process.env.RIDE_API_URL || '';

export const PARCEL_API_URL = process.env.PARCEL_API_URL || '';

export const FOOD_API_URL = process.env.FOOD_API_URL || '';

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
    process.stdout.write(JSON.stringify({ level: 'warn', message: '[API Proxy] Service URL not configured', timestamp: new Date().toISOString() }) + '\n');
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
    process.stdout.write(JSON.stringify({ level: 'warn', message: `[API Proxy] Upstream unreachable: ${url}`, error: err.message, timestamp: new Date().toISOString() }) + '\n');
    return null;
  }
}
