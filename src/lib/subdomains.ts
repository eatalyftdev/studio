/**
 * @fileOverview EataLyft — Apex Domain Routing Configuration
 *
 * Helper functions for path-based role routing.
 *
 * NOTE: the policy itself lives in `src/lib/route-policy.ts` (single source
 * of truth). This module re-exports it so existing importers keep working.
 * New code must import from `@/lib/route-policy` directly.
 */

export const APEX_DOMAIN = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';

export {
  PROTECTED_PREFIXES,
  PUBLIC_MARKETING_PREFIXES,
  PUBLIC_TRACKING_PREFIXES,
  isProtectedPath,
  isPublicMarketingPath,
  isPublicTrackingPath,
  sanitizeNextParam,
} from './route-policy';
