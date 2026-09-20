# MOBILE-AUDIT.md — Phase 0: apps, stacks, screens, decisions

> Source: `mobile/*` on disk + `mobile/AUDIT.md` (Apr 2026, still accurate).
> Shell is dead in this env — no `expo doctor`, no installs; versions from manifests.

## 1. App inventory (all Expo, all MIGRATE — none rebuild)

| App | Path | Stack | Screens (routes) | Bundle ID | Decision |
|---|---|---|---|---|---|
| Customer (user super-app) | `mobile/customer` | Expo SDK 51, expo-router 3, RN 0.74, reanimated, secure-store, maps, notifications, socket.io, zustand, firebase JS SDK | `(auth)` login/register/onboarding/index; `(tabs)` home/rides/food/wallet/profile; ride/[id], food/[restaurantId], parcel, bus ×4, hotel ×2 (web stub), history, notifications, services | `cm.eatalyft.customer`, scheme `eatalyft` | **MIGRATE** to `apps/eatalyft-user`, SDK latest stable |
| Driver (Pilot) | `mobile/driver` | Same family (SDK 51, router, maps, location+task-manager) | auth/onboarding/pending, dashboard, map, ride/[id]+complete, chats, history, wallet, payouts, profile | `cm.eatalyft.driver` | **MIGRATE** to `apps/eatalyft-driver` |
| Vendor | `mobile/vendor` | Same family (SDK 51, router, camera) | auth/register, dashboard, orders, menu, reviews, wallet, payouts, order reports, profile | `cm.eatalyft.vendor` | **MIGRATE** to `apps/eatalyft-vendor` |
| Agent (delivery) | `mobile/agent` | Same family (SDK 51, router, location) | auth, dashboard, orders, requests, delivery/[id], ride/[id]+complete, chats, history, wallet, payouts, profile | `cm.eatalyft.agent` | **MIGRATE** to `apps/eatalyft-agent` |
| Realtor | — | Does not exist | — | `cm.eatalyft.realtor` (reserved) | **NEW BUILD** `apps/eatalyft-realtor` |
| Station / Agency / Hotel / Handyman / Nanny / Creator / Dispatch / Ledger | — | Web-only panels (PWA) | — | — | Out of scope (web stays); deep-link *into* PWA where needed |

Rationale: uniform Expo 51 + expo-router + secure-store + reanimated across all four.
Nothing is React-Native-CLI or otherwise exotic — a lift-and-shift into a
Turborepo workspace plus SDK bump is strictly cheaper and safer than rebuilds.

## 2. Shared layer today → packages tomorrow

| Today (`mobile/shared/*.ts`) | Becomes | Notes |
|---|---|---|
| `firebase.ts`, `socket.ts`, `hooks.ts`, `store.ts` (zustand), `types.ts` | `packages/auth`, `packages/api-client`, `packages/types` | Split by concern; keep behavior |
| `api.ts` (typed fetch: ride/food/parcel/payment) | `packages/api-client` | **Extend**: FX (rates/quote/detect/currencies/preference), KYC (start/status/retry), wallet convert/balances, hotels, listings, locations |
| `theme.ts`, `utils.ts`, `components/` (HapticButton, Skeleton, EmptyState) | `packages/ui` + `packages/utils` | Re-tokenize to SAME `el-*` values (brand #DC2626 / #EF4444 dark, Poppins, 4px) via NativeWind |
| `backgroundLocation.ts`, `payouts.ts`, `alert-feedback.ts` | per-app or `packages/utils` | As-is |

## 3. Feature gaps vs PWA (what Phase 2+ must close in the user app)

| PWA capability (API exists) | Mobile today | Target |
|---|---|---|
| Multi-currency: `/api/fx/*` (rates, quote, detect, currencies, preference) | ❌ `formatCurrency` XAF-only | Geo-detect on first launch, selector, multi-currency wallets, quote countdowns, minor-unit formatting |
| KYC: `/api/kyc/*` hosted flow + deep-link return | ❌ Nothing | Verify screen, `expo-web-browser` + `eatalyft://kyc/return`, polling, tier-gated CTAs |
| Wallet convert + signed quotes | ❌ Display + topup CTA only | Full convert with quote flow + limits errors |
| Gift cards / eSIM / games / flights / virtual cards | ❌ Tiles greyed or absent | Native screens on same APIs |
| Hotels native | 🟡 Web stub | Booking.com-style module (§5) |
| Tx PIN + biometrics, device binding, session revoke, screenshot guard, jailbreak warning, IP-lockout copy | ❌ | Security milestone (§2) |
| In-app account deletion (store requirement) | ❌ | Soft-delete screen → blocked login |
| Push/environments/force-update/offline retry | 🟡 FCM wired; rest missing | Env configs, update channels, offline-tolerant lists |

## 4. Backend readiness (nothing to duplicate)

Supabase + Firebase Auth + EataPay stay canonical. All mobile calls go through
typed `api-client` to existing routes: `/api/fx/*`, `/api/kyc/*`,
`/api/wallet/*`, `/api/payments/*`, services, plus new hotels/listings/locations
APIs (Phases 3–5). Server remains the authority for RBAC, tiers, limits, quotes.

## 5. Infra gaps (must close before beta)

- `google-services.json` / `GoogleService-Info.plist` per app (placeholders only)
- `extra.eas.projectId` = `YOUR_EAS_PROJECT_ID` in every app.json → `eas init`
- No monorepo: npm per-app, no workspaces, no turbo, no shared TS strict base
- SDK 51 (late 2024) → latest stable SDK + Hermes + EAS Update channels
- No Sentry, no note of cert pinning, no Maestro/Detox, no CI mobile jobs
- Branded store assets still placeholders (per AUDIT.md)

## 6. Hotels backend today

`hotel_profiles` + bookings exist (migration `004`), PWA `/hotel/*` portal exists,
customer native flow is a web stub. Phase 5 builds the full module on top —
no schema guaranteed; verify `004` tables before writing migrations.
