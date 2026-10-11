/**
 * @fileOverview EataLyft — Panel access guard (single source of truth).
 *
 * NOTE: the policy itself lives in `src/lib/route-policy.ts` (single source
 * of truth). This module re-exports it so existing importers keep working.
 * New code must import from `@/lib/route-policy` directly.
 */
export {
  CHANGE_PASSWORD_PATH,
  canAccessPanel,
  evaluateAccess,
  isAdminPath,
  panelPrefixForPath,
  redirectInsteadOfForbidden,
  requiresAuth,
} from '../route-policy';
export type { AccessDecision, AccessInput } from '../route-policy';
