# COOKIE_DOMAIN design note

Status: design only. No auth code is changed, merged, or deployed by this note.
Needs explicit approval before implementation.

## 1. Problem

`src/lib/session-jwt.ts` derives the session cookie domain from
`NEXT_PUBLIC_APEX_DOMAIN`, defaulting to `eatalyft.cm`:

```ts
const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
...(isProd ? { domain: '.' + apex } : {})
```

`NODE_ENV` is `production` on Vercel Preview, so every Preview login sets
`Domain=.eatalyft.cm`. Browsers reject that cookie on
`<project>-<hash>.vercel.app`, so Preview sessions never stick. The local
verification reproduced this: `http://127.0.0.1:5001` failed while
`http://localhost:5001` worked because the cookie was host-scoped to
`localhost`.

There is a second, production-only bug: several clear paths omit `Domain`.
A cookie set with `Domain=.eatalyft.cm` cannot be cleared by a `Set-Cookie`
without `Domain`; the browser keeps the domain cookie and the user stays
signed in (or loops through an invalid-session redirect).

## 2. Proposal

Introduce a server-only `COOKIE_DOMAIN` variable and make it the **only**
source of the session cookie's `Domain` attribute.

| Environment | `COOKIE_DOMAIN` | Result |
| --- | --- | --- |
| Production | `.eatalyft.cm` | Domain cookie shared by `eatalyft.cm` and its subdomains |
| Preview | unset | Host-only cookie on the deployment hostname |
| Development / local | unset | Host-only cookie; no `Domain` attribute |
| Local custom domain | optional exact host | Host-only is preferred unless subdomain SSO is required |

`NEXT_PUBLIC_APEX_DOMAIN` stays for URL/subdomain redirect logic
(`src/lib/subdomains.ts`, `src/lib/auth-redirect.ts`,
`src/hooks/use-redirect-if-auth.ts`). It must no longer influence cookies.

Do **not** use a staging subdomain of `eatalyft.cm` for previews. Preview uses
the Vercel hostname with a host-only cookie.

## 3. Resolution and validation

Add a small helper (in `src/lib/session-jwt.ts` or a sibling module) used by
every set/clear path:

```ts
export function resolveCookieDomain(raw = process.env.COOKIE_DOMAIN): string | undefined
```

Rules:

- trim whitespace; empty string means "not set";
- accept `eatalyft.cm` and `.eatalyft.cm` and normalise to `.eatalyft.cm`;
- lowercase;
- reject schemes, paths, ports, query strings, and whitespace in the value;
- reject IP literals, `localhost`, and public suffixes such as `vercel.app`;
- invalid values fail closed (throw at cookie build) rather than silently
  producing a host-only cookie;
- add `COOKIE_DOMAIN` to `src/lib/env.ts` (feature registry, not boot-fatal) so
  `/api/health/env` and `npm run env:check` show it.

`buildCookieAttributes` keeps its current signature and always returns
`httpOnly: true`, `secure: NODE_ENV === 'production'`, `sameSite: 'lax'`,
`path: '/'`, and the computed `maxAge`. The `domain` key is present only when
`resolveCookieDomain()` returns a value.

`COOKIE_DOMAIN` is server-only. Do not add a `NEXT_PUBLIC_` variant.

## 4. Every place a session cookie is set or cleared

| # | Path | Operation | Current domain | Required change |
| --- | --- | --- | --- | --- |
| 1 | `POST /api/auth/session` (`src/app/api/auth/session/route.ts:277-289`) | Set after Firebase login (all portals: admin, customer, driver, vendor, hotel, handyman, nanny, agent, station, realtor) | `buildCookieAttributes` → `.eatalyft.cm` in production | Use `resolveCookieDomain()` via `buildCookieAttributes` |
| 2 | `DELETE /api/auth/session` (`same file:371-374`) | Logout for this device | `buildCookieAttributes({ clearing: true })` | Same helper; must match the set attributes |
| 3 | `DELETE /api/auth/session` fallback (`same file:378-386`) | Last-resort clear when session config is broken | No `domain` | Use the same resolved domain (or omit only when genuinely unset) |
| 4 | `POST /api/auth/logout` (`src/app/api/auth/logout/route.ts:20-27`) | Legacy Firebase logout | No `domain` | Replace manual options with `buildCookieAttributes({ clearing: true })` |
| 5 | `POST /api/auth/sessions` (`src/app/api/auth/sessions/route.ts:143-145`) | "Log out everywhere" clears this device | `buildCookieAttributes` | Same helper |
| 6 | `DELETE /api/auth/sessions` (`same file:95-121`) | Revoke one device; does **not** clear the current cookie | n/a | No change; document that the current device stays signed in |
| 7 | `POST /api/auth/signup/complete` (`src/app/api/auth/signup/complete/route.ts:43-50`) | Set cookie after OTP signup | No `domain` | Use `buildCookieAttributes`; this currently creates a host-only duplicate alongside the domain cookie |
| 8 | `POST /api/auth/delete-account` (`src/app/api/auth/delete-account/route.ts:133`) | Clear after account deletion | `maxAge: 0, path: '/'` only | Use `buildCookieAttributes({ clearing: true })` |
| 9 | `src/middleware.ts:265` | Clear a stale/invalid session while redirecting | `maxAge: 0, path: '/'` only | Use the resolved domain |
| 10 | `src/middleware.ts:132-136` | Clear legacy `supabase-auth-token`, `sb-access-token`, `sb-refresh-token`, `__session` | No `domain` | Leave legacy names alone; add a comment that they are not the session cookie |
| 11 | `src/app/api/auth/relay/route.ts` | Reads the cookie only | n/a | No change |
| 12 | `POST /api/auth/session` from `src/app/admin/change-password/page.tsx:86` | Re-mint after a password change | `buildCookieAttributes` | No code change beyond the helper |
| 13 | `src/lib/session-client.ts` | Browser helpers; POST/DELETE `/api/auth/session` | n/a | No change |
| 14 | `src/lib/logout.ts` (`performLogout`) | Admin and app logout; calls `clearSessionCookie()` | n/a | No change; inherits the fixed DELETE |
| 15 | `src/services/auth.service.ts:262`, `src/firebase/provider.tsx:258`, `src/components/auth/AuthListener.tsx:90`, `src/hooks/useLogin.ts:82,142`, `src/components/auth/LoginForm.tsx:106`, `src/app/admin/login/page.tsx:71`, `src/app/auth/pending/page.tsx:44`, `src/app/driver/pending/page.tsx:35` | Client logout calls DELETE `/api/auth/session` | n/a | No change; inherits the fixed DELETE |
| 16 | `src/utils/cache-cleanup.ts:23-28` | Client "clear all cookies" with `domain=${hostname}` | Host-scoped | Out of scope for the session cookie (HttpOnly is invisible here); keep, but never rely on it for logout |

### Refresh note

`POST /api/v2/auth/refresh` (`src/app/api/v2/auth/refresh/route.ts`) returns
new access/refresh tokens in the JSON body and sets **no** cookie. The admin
change-password flow is a session re-mint, not a v2 refresh, so it follows row
1/12. `/api/auth/relay` reads only.

### Admin note

- Admin login: `src/app/admin/login/page.tsx` → `POST /api/auth/session`
  (row 1).
- Admin change-password: `POST /api/auth/session` again (row 12).
- Admin logout: `performLogout()` → `clearSessionCookie()` → `DELETE
  /api/auth/session` (rows 2/14).
- "Log out everywhere" from user settings: `POST /api/auth/sessions` (row 5).

## 5. Test plan

All tests must run without touching production Firebase/Supabase.

### Unit: `tests/cookie-domain.test.ts`

| Case | Expected |
| --- | --- |
| `COOKIE_DOMAIN` unset | options have no `domain` key |
| `COOKIE_DOMAIN=''` / whitespace | no `domain` key |
| `COOKIE_DOMAIN='eatalyft.cm'` | `domain === '.eatalyft.cm'` |
| `COOKIE_DOMAIN='.eatalyft.cm'` | `domain === '.eatalyft.cm'` |
| `COOKIE_DOMAIN='EATALYFT.CM'` | lowercased `.eatalyft.cm` |
| `COOKIE_DOMAIN='https://eatalyft.cm'` | throws |
| `COOKIE_DOMAIN='eatalyft.cm:443'` | throws |
| `COOKIE_DOMAIN='localhost'` / `127.0.0.1` | throws |
| `COOKIE_DOMAIN='vercel.app'` | throws (public suffix) |
| `clearing: true` | `maxAge === 0`, same `domain`, `path`, `secure`, `sameSite` |
| `NEXT_PUBLIC_APEX_DOMAIN` changes | cookie options do not change |

### Route-level header tests

Call the route handlers with mocked auth/DB and assert the raw `Set-Cookie`
header:

- `POST /api/auth/session` with `COOKIE_DOMAIN=.eatalyft.cm` → contains
  `Domain=.eatalyft.cm; Path=/; HttpOnly; SameSite=Lax`; in production also
  `Secure`.
- `POST /api/auth/session` with `COOKIE_DOMAIN` unset → no `Domain` token.
- `DELETE /api/auth/session`, `POST /api/auth/logout`,
  `POST /api/auth/sessions` (everywhere), `POST /api/auth/signup/complete`,
  `POST /api/auth/delete-account`, and the middleware stale-clear path → the
  clear cookie uses the **same** domain as the set cookie and
  `Max-Age=0`.
- A cookie set with `Domain=.eatalyft.cm` is cleared by all clear paths; this is
  the regression that currently leaves users signed in.

### Browser / E2E

- Preview-shaped host: run the app on a non-apex host (e.g. `localhost` or a
  Playwright mapped host) with `COOKIE_DOMAIN` unset; log in, reload, and
  confirm the session survives (host-only cookie).
- Production-shaped host: serve `eatalyft.cm` (or a hosts-file alias) with
  `COOKIE_DOMAIN=.eatalyft.cm`; log in at the apex, open a subdomain, and
  confirm the session is shared; logout from the subdomain and confirm the
  cookie is gone at the apex.
- Admin: login, change-password re-mint, logout; assert no cookie remains.
- Do not run these against production; use the staging project.

### Manual acceptance

- `curl -i` on the Preview deployment shows `Set-Cookie: __eatalyft_session=...`
  with **no** `Domain`.
- Production shows `Domain=.eatalyft.cm`.
- Logout clears the cookie in DevTools (Application → Cookies) in both shapes.

## 6. Rollout and rollback

1. Add `COOKIE_DOMAIN` and the helper on a short-lived branch; add the tests.
2. Set `COOKIE_DOMAIN=.eatalyft.cm` in **Production** only.
3. Deploy Preview with `COOKIE_DOMAIN` unset; verify host-only login.
4. Deploy Production; verify apex + subdomain login and logout.
5. Existing production cookies already use `.eatalyft.cm`, so the first
   deployment does not force a logout; the fixed clear paths finally remove
   them correctly.

Rollback: revert the commit, or unset `COOKIE_DOMAIN`. Unsetting it makes new
cookies host-only; old domain cookies remain until expiry or until a clear with
`Domain=.eatalyft.cm` runs. Keep the previous deployment available for Vercel
Instant Rollback.

## 7. Approval gates

- Auth code: no merge without explicit approval.
- Do not change `NEXT_PUBLIC_APEX_DOMAIN` semantics in the same commit.
- Do not use `staging.eatalyft.cm` for previews.
- Do not deploy until the Vercel Preview scope report is complete.
