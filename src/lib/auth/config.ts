/**
 * Legacy role maps — DO NOT EXTEND. Import from `@/lib/route-policy` instead.
 *
 * These maps used to hardcode one entry per role and drifted (influencer →
 * a deleted login, customer → a nonexistent `/login`). They now re-export the
 * canonical policy, which derives everything from `ROLE_CONFIG`.
 */
export {
  LOGIN_ALLOWED_ROLES,
  allLoginPages as ALL_LOGIN_PAGES,
  getDashboardForRole as getDashboard,
  getDashboardForRole,
  getLoginForRole as getLoginPage,
  getLoginForRole,
  getLoginPathForRoute as getLoginForPath,
  getLoginPathForRoute,
} from '../route-policy';
export type { EatalyftRole as AppRole } from './role-config';
