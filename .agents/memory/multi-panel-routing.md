---
name: Multi-panel role routing
description: EataLyft has 5 files that define role→dashboard/login routing and must be kept in sync when adding a new panel or role.
---

## The 5 routing files (must all be updated together)

| File | What it controls |
|---|---|
| `src/lib/auth/roles.ts` | Middleware source-of-truth: `ROLE_DASHBOARD`, `ROLE_LOGIN`, `AUTH_PROTECTED_PREFIXES`, `ALL_LOGIN_PAGES`, `ADMIN_ROLES`, `getLoginForPath` |
| `src/lib/auth/config.ts` | Hook source-of-truth (same data, used by `useLogin`, `useSignup`, `getDashboardForRole`). Must mirror `roles.ts`. |
| `src/lib/role-routes.ts` | Edge-safe utility (`ROLE_DASHBOARD_MAP`, `ROLE_LOGIN_MAP`, `getDashboardForRole`, `getLoginPathForRoute`). Used by `AppInitializer`, `app-entry`, `unauthorized` |
| `src/components/AppInitializer.tsx` | `ROLE_ROUTE_MAP` — client-side role guard that checks each route prefix against allowed roles |
| `src/components/auth/SubdomainLogin.tsx` | `PORTAL_ALLOWED_ROLES` — which Firebase roles can log in through each portal's login page |

## Panel → role mapping (as of last audit)

| Panel prefix | Allowed roles |
|---|---|
| `/admin/` | admin, superadmin, super_admin |
| `/vendor/` | vendor |
| `/driver/` | driver |
| `/agent/` | agent |
| `/dispatch/` | dispatch, dispatcher |
| `/creator/` | creator, influencer |
| `/influencer/` | influencer, creator (alias path) |
| `/handyman/` | handyman |
| `/nanny/` | nanny |
| `/hotel/` | hotel, hotel_manager |
| `/agency/` | agency, agency_manager |
| `/station/` | sub_agent |
| `/ledger/` | ledger, accountant |
| `/user/` | user, customer |

## Key gotchas

**Why:** Missing entries caused 401 loops, wrong-panel redirects, and login shell showing wrong branding.

- `subdomainContext.tsx` maps URL segments to `ROLE_REGISTRY` keys. `station` URL must return `key:'station'` (not `sub_agent`) for `ROLE_AUTH_CONFIG` lookups to work. `influencer` URL must return `key:'influencer'`.
- `influencer` role's dashboard is `/creator/dashboard` — the `/influencer/dashboard` page does not exist.
- `accountant` role's dashboard is `/ledger/dashboard` (not `/admin/dashboard`).
- `dispatch` role's login is `/dispatch/login` (not `/admin/dispatch/login`).
- `api-client.ts` `handlePermanent401` must list all portal paths for the 401→login redirect to work.
- `AppInitializer.tsx` `isPublicUnblockedPath` already covers all login/signup paths — no need to update when adding a panel.

**How to apply:** When adding any new panel, update all 5 files above.
