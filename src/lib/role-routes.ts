/**
 * @fileOverview EataLyft — Centralized Role Routing Map
 *
 * NOTE: the policy itself lives in `src/lib/route-policy.ts` (single source
 * of truth), derived from `ROLE_CONFIG` + `canonicalRole` so aliases
 * (influencer→creator, shop/store→vendor, station→sub_agent) can never drift.
 * This module re-exports it so existing importers keep working. New code must
 * import from `@/lib/route-policy` directly.
 */
export {
  getCollectionForRole,
  getDashboardForRole,
  getLoginForRole,
  getLoginPathForRoute,
} from './route-policy';
