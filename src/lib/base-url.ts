/**
 * EataLyft — Base URL Utility
 *
 * Next.js server-side code (route handlers, server actions, AI flows) cannot
 * resolve relative URLs like `/api/something`. Use `getBaseUrl()` to build an
 * absolute URL whenever you need to call an internal Next.js API route from
 * server-side code.
 *
 * Client-side code (components, hooks) can continue using relative URLs — the
 * browser resolves them automatically.
 *
 * Usage:
 *   import { getBaseUrl, internalUrl } from '@/lib/base-url';
 *
 *   // In a server action or route handler:
 *   const res = await fetch(internalUrl('/api/services/parcel/create'), { ... });
 */

/**
 * Returns the base URL of the application.
 *  - Browser:  empty string (relative URLs work fine)
 *  - Server:   NEXT_PUBLIC_BASE_URL env var (must be set in production)
 *              Falls back to a localhost URL in development.
 */
export function getBaseUrl(): string {
  if (typeof window !== 'undefined') {
    // Client — relative URLs resolve against the current origin
    return '';
  }

  // Server — must use an absolute URL
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, '');
  }

  // Development fallback
  const port = process.env.PORT || '5000';
  return `http://localhost:${port}`;
}

/**
 * Builds an absolute URL for an internal Next.js API route.
 * Safe to call from both client and server.
 *
 * @example
 *   internalUrl('/api/services/parcel/create')
 *   // → '' + '/api/...'  on the client  (relative)
 *   // → 'https://app.eatalyft.cm/api/...'  on the server  (absolute)
 */
export function internalUrl(path: string): string {
  const base = getBaseUrl();
  const safePath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${safePath}`;
}
