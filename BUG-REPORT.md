# BUG-REPORT.md — mobile program (Phases 0–6)

> Evidence rule: nothing below was executed — shell is dead in this
> environment (every command times out, including `echo`). "Tested" means
> static review against repo sources. No green runs are claimed. The
> verification column says exactly how to reproduce each check locally.

## 1. Found during build (fixed, static evidence)

| # | Finding | Evidence | Fix | Verify |
|---|---|---|---|---|
| 1 | `mobile/shared/theme.ts` had no `Colors.muted`/`Colors.card` — all 8 new screens would render invisible text | grep theme.ts (keys: primary/white/background/surface/border/…) | Added `muted`/`card` aliases | `npx tsc --noEmit` per app + eyeball dark theme |
| 2 | Dead Send/History buttons in customer wallet tab | wallet.tsx:149-156 `TouchableOpacity` with no `onPress` | Wired Send → new send screen, History → `/history/`, added Convert | Tap each on device |
| 3 | `src/app/api/locations/route.ts` could not serve sub-paths | App Router: file only matches exact path | Split into `countries`/`cities`/`neighborhoods` routes + index | curl each |
| 4 | Same trap in hotel manage + admin hotels routes | Pathname-branching in one file | Extracted `src/lib/hotel-manage.ts` + `admin-hotels.ts`, thin route files | `npm run typecheck` |
| 5 | Duplicate listing-create paths (`POST /api/listings` + `/create`) | Two files written | Canonical `POST /api/listings`; `/create` → explicit 410 | curl both |
| 6 | Duplicate report/viewings handler in one file | Two POST semantics, one file | Split `viewings` route out | curl both |
| 7 | `hold_hotel_inventory` edit risk (blind plpgsql) | No local psql | Kept single small function, guarded inputs, piggyback expiry | `npx supabase db push` + race two holds, expect one 409 |
| 8 | Foreign-price formatting bug (browse/detail treated foreign minor as XAF) | Code review | Original-currency rendering + `approximate` flag | Browse USD-priced listing |
| 9 | Realtor register dropped the verified phone | `phone: null` write | Persisted `ob.phone` from OTP verify receipt | Register → check `realtors/{uid}` |
| 10 | Realtor dashboard stale “Coming in Phase 4” card | Phase 4 shipped | Quick links (new listing, inbox) | Open dashboard |
| 11 | Inbox reply box had no backend (dead UI) | No reply endpoint by design | Copy-to-clipboard quick replies + contact-hint copy | Tap a quick reply, paste elsewhere |
| 12 | `verifyUnlockToken` double-encoded instead of round-tripping base64url | Code review (KYC Phase 7) | Canonical round-trip check | `npm run test:unit` (kyc-vault) |
| 13 | Unused imports/vars across new files (`rateXafTo`, `router`, `reply`, `void` hacks) | Read-throughs | Removed at write time | `tsc --noEmit` (noUnusedLocals where on) |
| 14 | Realtor `_layout` referenced `./ErrorBoundary` + `./sentry` (wrong dir) | Import vs disk | Local `lib/ErrorBoundary.tsx`, fixed import, wrapped Stack | Boot realtor app |
| 15 | Hotel search/detail used hooks conditionally (`useCurrency` in helper) | Rules-of-hooks review | Hoisted `language` to component top | `tsc` + eslint |

## 2. Could not verify (open — needs a live environment)

- [ ] `npm run test:unit` (incl. new `mobile-contracts`) — never executed here
- [ ] `npx tsc --noEmit` for web + each mobile app + packages
- [ ] `npx expo-doctor` per app; SDK upgrade (`mobile/EXPO-UPGRADE.md`) unrun
- [ ] `node scripts/mobile-to-monorepo.mjs --dry` then for real
- [ ] `npx supabase db push` (locations, listings, hotels migrations + reverses)
- [ ] Maestro flows (`maestro/flows/*.yaml`) on staging builds
- [ ] KYC sandbox end-to-end on mobile deep link (`eatalyft(-realtor)://kyc/return`)
- [ ] Hotel double-book race, hold expiry, idempotent re-POST, cancel/refund math
- [ ] Low-end Android + poor-network pass (Hermes, bundle size, list jank)
- [ ] Store assets, google-services plists, EAS project IDs, Play/App review
- [ ] Lighthouse/PWA checks on `/listings`, `/hotels/**`, `/profile/verify`

## 3. Known limitations by design (not bugs)

- Realtor app is English-only (customer new screens are EN/FR via `shared/locale`).
- Hotel charging is XAF-only in v1 (explicit 422 otherwise).
- Radius search is a lat/lng bbox; exact distance is client-side.
- Rate-limit rules page is a stored rulebook (enforcement hookup documented).
- Universal links need `assetlinks.json` / AASA + native assoc domains (EAS-STRATEGY).
- `/api/app/version` for hard force-update does not exist yet (`updates.ts` contract).

## 4. Rollout log

| Date (UTC) | Build | Channel | Notes |
|---|---|---|---|
| 2026-09-21 | — | — | Code-complete, zero runtime verification (this env). Fill on first device run. |
