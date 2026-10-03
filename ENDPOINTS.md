# ENDPOINTS — Push-Ready Route Map + Test Guide

Covers the release surface: health/env, auth (register/login), OTP signup,
FX, KYC, wallet, webhooks, admin OTP/vault. The full pre-existing inventory
lives in `ARCHITECTURE.md` §endpoint tables; this doc is the verification
checklist for push readiness.

## How to test

```bash
npm run test:unit          # pure unit tests (no backend): tests/auth-fixes, tests/env-registry, tests/otp-core, ...
npm run env:check          # local env snapshot (names only)
npm run dev                # terminal 1 — dev server on :5000
npm run smoke              # terminal 2 — status-code smoke (no secrets, no money movement)
BASE_URL=https://staging.eatalyft.cm npm run smoke   # staging pass
```

`scripts/smoke-endpoints.mjs` asserts status codes only, using invalid input —
nothing can succeed destructively. `POST /api/v2/auth/signup` smoke uses a
weak password and expects `400` (Fix 1 proof).

## Auth legend

| Tag | Meaning |
|---|---|
| `public` | No auth; IP rate-limited via `serverRateLimit`. |
| `session` | `__eatalyft_session` cookie (HS256, middleware-verified). |
| `v2` | `Authorization: Bearer <accessToken>` (v2 JWT pair). |
| `admin` | `withAdminAuth(handler, permission)` — session + RBAC permission. |
| `secret` | Shared-secret header (`CRON_SECRET`, `MESOMB_SERVICE_KEY`, …). |
| `hmac` | Provider HMAC signature on raw body. |

## 1. Health / env (new + existing)

| Method | Path | Auth | Expect |
|---|---|---|---|
| GET/HEAD | `/api/health` | public | `200` + `{ status }` |
| GET/HEAD | `/api/health/env` **(new)** | public | `200` + `{ ok, missingBoot[], keys[] }` — names/booleans only, never values; `X-Env-OK: 0/1` |
| GET | `/api/health/{wallet,rides,payments,food,dispatch,database,bus}` | public | `200` per-service |

## 2. Register / login (fixed — see FIXES.md)

| Method | Path | Auth | Expect |
|---|---|---|---|
| POST | `/api/v2/auth/signup` | public (10/min/IP) | `201` + token pair; weak password → `400 VALIDATION_ERROR`; taken email → `409 EMAIL_TAKEN` (incl. race loser); bad role → `400 INVALID_ROLE` |
| POST | `/api/v2/auth/login` | public (10/min/IP) | `200` + token pair + safe profile; unknown/wrong → `401 INVALID_CREDENTIALS` (no enumeration); suspended → `403 ACCOUNT_SUSPENDED`; deleted → `403 ACCOUNT_DELETED` |
| POST | `/api/auth/session` | public (Firebase `idToken` in body) | `200` + `{ role, uid }`, sets `__eatalyft_session`; bad token → `401`; no secret → `503` |
| DELETE | `/api/auth/session` | public | `200`, clears cookie |
| POST | `/api/auth/signup/phone` | public + abuse guards | `200` + `{ masked, retryAfterSec }`; flood → `429 BLOCKED`; cooldown → `429 COOLDOWN` |
| POST | `/api/auth/signup/verify` | public | `200` + `{ signupToken, loginHint }`; typo → `401 WRONG_CODE` (attempts left); exhausted → `410 CODE_DEAD`; **typos no longer IP-block** (Fix 3) |
| POST | `/api/auth/signup/profile` | signup token | `400 INVALID_PROFILE` on weak `secret` (Fix 1 — was min 6) |
| POST | `/api/auth/signup/complete` | signup token | account creation; duplicate number → `409 ALREADY_REGISTERED` |
| POST | `/api/auth/otp/{request,verify}` | public + abuse guards | login-code path for registered numbers (no enumeration) |
| POST | `/api/auth/check-email`, `/api/auth/check-phone` | public | availability hints (generic shapes) |

## 3. FX (public quotes, secret refresh)

| Method | Path | Auth | Expect |
|---|---|---|---|
| POST | `/api/fx/quote` | public (30/min/IP) | `200` + signed quote; bad body → `400`; stale → `503 STALE_RATES` |
| GET | `/api/fx/rates`, `/api/fx/currencies` | public | `200` |
| GET | `/api/fx/refresh` | `secret` (`CRON_SECRET` Bearer) | engine status |
| POST | `/api/fx/refresh` | `secret` | triggers refresh; wrong token → `401/403` |
| GET | `/api/wallet/balances`, POST | `/api/wallet/convert` | `session`/`v2` |

## 4. KYC (vault-first, env fallback)

| Method | Path | Auth | Expect |
|---|---|---|---|
| POST | `/api/kyc/start` | `session`/`v2` | Didit session; unconfigured → `503 KYC_NOT_CONFIGURED` |
| GET | `/api/kyc/status` | `session`/`v2` | status probe |
| POST | `/api/kyc/retry` | `session`/`v2` | re-entry |
| POST | `/api/webhooks/didit` | `hmac` (`DIDIT_WEBHOOK_SECRET`, V2-canonical) | unsigned → `401` |

## 5. Payments / webhooks

| Method | Path | Auth | Expect |
|---|---|---|---|
| POST | `/api/webhook/notchpay` | `hmac` (`x-notch-signature`, raw body) | empty body → `400`; bad signature → `401`; duplicate event id → `200` no-op. **Single source of truth for Notch-routed payments.** |
| POST | `/api/webhook/mesomb` | `hmac` (`X-MeSomb-Webhook-Signature`) | unsigned → `401`; drain/fallback only (MeSomb-routed payments) |
| POST | `/api/mesomb/callback` | delegates to above | — |
| POST | `/api/webhooks/whatsapp` | `hmac` (`X-Hub-Signature-256`, raw body) | GET verify: bad token → `403` |
| POST | `/api/payments/initiate` | `session`/`v2` | routes Notch → MeSomb; **no active gateway → `503 INIT_FAILED`**; unknown method → `400 UNSUPPORTED_METHOD` |
| GET | `/api/payments/status?ref=<trxID>` | `session` | Notch-routed → API re-verify; MeSomb-routed → Firestore status |
| GET | `/api/transactions/<trxID>` | `session` | poll fallback (owns check) |
| GET | `/payment/return?trxID=<trxID>` | public | hosted-checkout return — polls server truth, never trusts query params |

**Reference format (all payments):** `EATALYFT-<SERVICE_TYPE>[-<AGENCY_SLUG>][-<BRANCH_SLUG>]-<UNIQUE_ID>` —
service types `RIDE · FOOD · PARCEL · BUS · HOTEL · RENTAL · WALLET`
(see `src/lib/payments/reference.ts`).

## 6. Admin (RBAC)

| Method | Path | Auth | Expect |
|---|---|---|---|
| GET/POST | `/api/admin/otp/{settings,logs,blocks,analytics}` | `admin` | unauthenticated → `401/403` |
| GET/... | `/api/admin/kyc/{queue,review,sessions/[id],settings}` | `admin` | — |
| GET/... | `/api/admin/fx/{overview,margins,override,countries}` | `admin` | — |
| GET/POST | `/api/admin/integrations/**` | `admin` | vault CRUD; unlock is password-gated |
| GET | `/api/admin/whatsapp/*`, `/api/admin/waha/*` | `admin` | gateway ops |

## 7. Notifications + dispatch (Phases 1–3)

| Method | Path | Auth | Expect |
|---|---|---|---|
| GET/PATCH | `/api/notifications` | `withAuth` (session/Bearer) | own items + unread; PATCH `{all:true}` clears everywhere |
| GET/PUT | `/api/notifications/preferences` | `withAuth` | merged prefs; PUT validates keys |
| POST/DELETE | `/api/notifications/tokens` | `withAuth` | register/revoke (sha256 ids, owner-only) |
| POST | `/api/notifications/test` | `admin` (`notifications:broadcast`) | real fan-out, salted dedupe |
| GET/POST | `/api/dispatch/alerts` | `withAuth` | unacked urgent; POST acks; GET runs escalation sweep |
| POST | `/api/orders/transition` | `withAuth` + party check | `confirmed/assigned/picked_up/in_transit/delivered/cancelled`; terminal → `409` |

## 8. Listings / realtor (Phase 4)

| Method | Path | Auth | Expect |
|---|---|---|---|
| POST | `/api/listings/[id]/inquire` | `verifyToken` | `inquiry.created` → owner; contact for participants |
| POST | `/api/listings/[id]/inquiries/[threadId]/reply` | participant only | `inquiry.replied` → other side |
| POST | `/api/listings/[id]/viewings` | `verifyToken` | `viewing.requested` → owner |
| PATCH | `/api/listings/viewings/[id]` | owner/requester | accept/decline/reschedule/cancel/complete; complete unlocks reviews |
| POST | `/api/listings/[id]/contact` | `verifyToken` + gates | E.164 + wa.me/tel + Verified; logged + rate-limited |
| GET/POST | `/api/listings/[id]/reviews` | GET public / POST authed | approved-only, hidden until ≥1; POST needs done viewing |
| POST | `/api/listings/[id]/reviews/[reviewId]/report` | authed | abuse queue with review_id |
| GET | `/api/realtors/[uid]/rating` | public | aggregate, `rated:false` until ≥1 |
| POST/DELETE | `/api/listings/[id]/save` | authed | follow for price-drop pings |
| GET/POST/DELETE | `/api/saved-searches` | authed | match on approve → `listing.live` |
| POST | `/api/admin/listing-reviews` | `admin` (`content`) | approve recomputes aggregates |
| POST | `/api/hotels/book` | `verifyToken` | `booking.created` → manager + guest |
| POST | `/api/hotels/bookings/[id]/cancel` | guest | `booking.updated` → manager + guest |

## 9. Notify admin (Phase 6)

| Method | Path | Auth | Expect |
|---|---|---|---|
| GET/PUT/DELETE | `/api/admin/notify/routing` | `view` / `manage` | matrix defaults + overrides; PUT validates rule; unknown event → 400 |
| GET/PUT | `/api/admin/notify/templates` | `view` / `manage` | EN/FR overrides; empty clears to built-in |
| GET/POST/DELETE | `/api/admin/notify/sounds` | `view` / `manage` | ≤500KB mp3/wav/ogg → `notification-sounds` bucket |
| GET | `/api/admin/notify/logs` | `view` | deliveries + per-channel stats (windowed) |
| GET | `/api/admin/notify/tokens` | `view` | counts only, never raw tokens |
| POST | `/api/admin/notify/broadcast` | `broadcast` | role/city/country targeting, ≤500, audited |
| Vault | Third-Party cards `webpush` + `expo_push` | unlock + audit | senders read vault-first, env fallback |

## Push-readiness checklist (per deploy)

1. `npm run env:check -- --strict` → exit 0 (all boot keys configured, non-placeholder).
2. `GET /api/health/env` → `{ ok: true }`.
3. `npm run smoke` → all PASS against the deploy.
4. `GET /api/health` → `status` healthy; sub-healths green.
5. Cron `POST /api/fx/refresh` authorised (Vercel cron Bearer = `CRON_SECRET`).
6. `node scripts/scan-secrets.mjs` → clean (CI enforces too).
