/**
 * EataLyft API Configuration — RETIRED microservice proxy (monolith).
 *
 * Phase 1 monolith consolidation: the standalone Railway microservices
 * (rides / food / parcel) and the EataPay/MeSomb payment microservice were
 * folded into this Next.js app. Every route executes in-app via the Firebase
 * Admin SDK; nothing proxies outward anymore.
 *
 * This module is kept as a deprecated stub so any lingering import does not
 * break the build. New code must NOT use it — call the in-app logic directly.
 *
 * Removal log (see ARCHITECTURE.md §20):
 *   - RIDE_API_URL / FOOD_API_URL / PARCEL_API_URL env vars: retired.
 *   - proxyToService: retired; always returns null (no upstream).
 *   - MESOMB_MICROSERVICE_URL / EATAPAY_INTERNAL_KEY / MESOMB_SERVICE_KEY /
 *     USE_EXTERNAL_PAYMENT_SERVICE: retired (native in-system execution).
 *   - mesomb-microservice/ directory: deleted.
 *   - Only JARVIS / Elyft AI remains a separate service (by design).
 *
 * @deprecated Do not import in new code.
 */

export const RIDE_API_URL = '';

export const PARCEL_API_URL = '';

export const FOOD_API_URL = '';

export const API_TIMEOUT_MS = 12000;

/**
 * Retired proxy — always resolves to null so callers fall through to the
 * in-app implementation. Preserved only for backward-compatible imports.
 *
 * @deprecated All traffic is served by the monolith. Do not call.
 */
export async function proxyToService(
  _url: string,
  _method: 'GET' | 'POST',
  _authHeader: string | null,
  _body?: object
): Promise<Response | null> {
  if (process.env.NODE_ENV === 'development') {
    console.warn('[API Proxy] proxyToService is retired — serving from the monolith.');
  }
  return null;
}
