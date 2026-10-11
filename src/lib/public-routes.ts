/**
 * Route classification — ONE config for the whole system.
 *
 * NOTE: the policy itself lives in `src/lib/route-policy.ts` (single source
 * of truth). This module re-exports it so existing importers keep working.
 * New code must import from `@/lib/route-policy` directly.
 */
export type { RouteKind } from './route-policy';
export { classifyRoute, isPublicRoute } from './route-policy';
