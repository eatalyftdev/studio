# EataLyft Master Prompt — Proposal Package for Sign-off

**Status:** Proposal only. No production code changes were made for these four workstreams. The current focused-core redesign remains separate and uncommitted in the working tree.

## Pre-flight findings

The repository architecture is Next.js 15 with Firebase Auth/Firestore, Supabase reserved for payment synchronization, a standalone EataPay/MeSomb microservice wrapper, and Expo applications for User, Driver, Agent, and Vendor roles. Monetary values are represented as integer XAF amounts. Firebase Admin SDK remains server-side only, mobile apps do not call Supabase directly, and the existing session/JWT and webhook patterns must remain authoritative.

The current Games implementation is policy-only: `src/lib/games-policy.ts` disables the feature and blocks monetary reward terms, while `src/app/games/page.tsx` presents safety rules and an inactive state. There are currently no game definitions, play-history records, leaderboard aggregations, masking rules, or anti-abuse services.

The current checkout implementation is already centralized in `src/app/checkout/page.tsx`, but it is a large mixed-responsibility route. It contains shared totals, promo validation, wallet/MoMo/cash selection, Firestore writes, service-specific creation branches, payment listeners, finalization, and redirect logic in one component. The existing flow covers Food, Ride, Bus, Handyman, and Nanny branches, while Hotel is finalized by redirect but does not appear to have an equivalent creation branch in the inspected section.

The current payment wrapper in `src/lib/mesomb-client.ts` distinguishes collection from payout. Collection calls `POST /api/payments/collect`; the existing payout-like operation is named `depositPayment()` and calls `POST /api/payments/deposit`. This confirms the application-level endpoint mapping, but it does **not** independently confirm the external EataPay microservice contract. That contract must be confirmed with the EataPay service owner before enabling real payouts.

The current internal wallet transfer UI already exists at `/profile/wallet/send`. It performs recipient lookup by phone or email, shows a recipient confirmation card, applies a fixed 3% fee, enforces a current minimum of XAF 100 and maximum of XAF 1,000,000, and posts to `/api/wallet/lookup` and `/api/wallet/transfer`. The current implementation should be treated as a scaffold requiring security and limit review, not as final approval for expanding money movement.

## Workstream 1 — Games and Rewards

### Proposed five games

| Game | Session design | Ranking metric | Allowed reward |
|---|---|---|---|
| **Route Recall** | A short bus-route and Cameroon destination quiz with five questions per session. | Correct answers per session, then fastest completion time. | Points and occasional bus-ticket discount codes. |
| **Stay Match** | A memory/matching game using hotel amenities, room types, and destination cards. | Completed boards, then best completion time. | Points or hotel-booking discount codes. |
| **Fix-It Quiz** | A lightweight home-maintenance and safety trivia game. | Correct answers per session and weekly streak. | Points or handyman-service discount codes. |
| **Daily Journey Streak** | One daily check-in challenge with a rotating service question or mini-task. | Consecutive daily streak length. | Non-transferable points and in-app perks. |
| **Service Scratch Reveal** | A free, server-authorized reveal after an eligible engagement action. It is not purchased and has no cash value. | Reveals completed, with a daily cap; no competitive ranking required. | Fixed points or a discount-code tier selected server-side. |

The proposed initial scope deliberately avoids cash-prize mechanics, paid spins, wagered outcomes, cash-in, cash-out, or transferable game balances. A game may grant points, a fixed discount code, or an in-app perk redeemable against active services such as bus tickets, hotel bookings, or approved home services.

### Leaderboard privacy proposal

The recommended public display scheme is an immutable generated handle such as `Player-7K4M`. It should not contain a phone number, email address, full name, or reversible identifier. Only the logged-in user’s own row may show their verified account name, and only to that user. Other players, including friends, see generated handles only. The same masking rule should apply to every game and every overall leaderboard.

The user must approve this masking scheme before implementation. If the business prefers a human-readable display, the alternative is first name plus last initial, but the generated-handle approach provides stronger privacy and avoids accidental disclosure from common names.

### Proposed data model and aggregation

| Record | Purpose | Key fields |
|---|---|---|
| `game_definitions` | Versioned game catalogue and rules. | `gameId`, `version`, `enabled`, `dailyCap`, `rewardPolicy`, `rankingMetric`. |
| `game_plays` | Immutable server-created play history. | `uid`, `gameId`, `startedAt`, `completedAt`, `result`, `points`, `rewardCode`, `idempotencyKey`. |
| `game_leaderboards_daily` | Cached daily/weekly ranking documents. | `gameId`, `period`, `playerHandle`, `uidHash`, `score`, `rank`, `updatedAt`. |
| `game_player_profiles` | Stable generated public handle and aggregate counters. | `uid`, `publicHandle`, `pointsTotal`, `streak`, `createdAt`. |

The recommended ranking approach is server-side play recording plus cached aggregation. A scheduled aggregation job is cheaper and more predictable than recomputing every player’s rank on every page view. The tradeoff is that leaderboard positions may be delayed by a few minutes. A live query can be added later for low-volume launch periods, but it should not be the only design because it becomes expensive and harder to protect against ranking abuse at scale.

### Anti-abuse baseline

Results must be generated and validated server-side. The client may request a session but may never submit authoritative points or reward values. Each game should have a per-user daily cap, an idempotency key, a minimum session duration where appropriate, and server timestamps. Proposed defaults are one Daily Journey Streak action per day, three Service Scratch Reveals per day, and twenty competitive quiz/memory sessions per day. These values require business approval and should remain configurable through admin/remote configuration.

## Workstream 2 — Payments Expansion

### Endpoint mapping requiring confirmation

| Capability | Current application mapping | Proposal status |
|---|---|---|
| External mobile-money collection | `POST /api/payments/collect` through `collectPayment()` | Existing and understood. Reuse webhook-authoritative status. |
| External mobile-money payout | `POST /api/payments/deposit` through `depositPayment()` | Present in application code, but the external EataPay contract must be confirmed before activation. |
| Internal wallet-to-wallet transfer | `POST /api/wallet/transfer` with Firestore transaction behavior | Existing UI/API scaffold. Requires security and fee-limit review before expansion. |
| Refund/reversal | `POST /api/payments/refund` through `refundTransaction()` | Existing wrapper. Must be linked to reconciliation and authorization rules. |

The critical distinction is that `/api/payments/collect` is for charging a user, while `/api/payments/deposit` is the application’s current payout-like path. The EataPay provider must confirm the exact request schema, supported MTN/Orange service identifiers, webhook behavior, idempotency semantics, reversal behavior, and whether the endpoint is permitted for arbitrary third-party mobile-money numbers.

### Proposed transaction controls for review

These are conservative **starting proposals**, not approved financial limits:

| Flow | Proposed per-transaction cap | Proposed daily cap | Additional control |
|---|---:|---:|---|
| Internal wallet transfer | XAF 250,000 | XAF 500,000 | Recipient confirmation, step-up PIN/OTP for risk events, idempotency key. |
| Mobile-money payout | XAF 100,000 | XAF 250,000 | Verified destination number, PIN/OTP, payout-provider confirmation, manual review threshold. |
| Service checkout from wallet | Existing service-specific balance rules | Existing operational rules | Preserve current wallet debit and webhook/reconciliation behavior. |

The current internal transfer UI uses a fixed 3% fee and an XAF 100–1,000,000 amount range. I recommend replacing hardcoded values with server-side configuration and presenting the exact fee before confirmation. The fee, caps, risk thresholds, and whether a payout fee is flat or percentage-based require explicit business and compliance sign-off.

Both flows should use an idempotency key derived from the authenticated user, operation type, client request ID, and server nonce. Every ledger entry should have a stable reference, immutable amount/currency, sender/recipient or payout destination, fee, status, timestamps, and reconciliation metadata. Statuses should be `pending`, `processing`, `success`, `failed`, or `reversed`; wallet balances should change only after authoritative server-side transaction success, never from a client response alone.

The direct payout flow should not be implemented until the EataPay endpoint contract and operational approval are confirmed. This is a real-money movement feature and should receive a separate security/compliance review before activation.

## Workstream 3 — Shared Checkout Redesign

### Current duplication and boundary audit

The current checkout route already centralizes the experience, but the responsibilities are interleaved. The main duplication is not multiple checkout pages; it is repeated service-specific branching, mission creation, payment finalization, record updates, and redirect behavior inside one large client component.

The recommended structure is:

```text
CheckoutShell
├── OrderSummary
├── VerticalDetails
│   ├── BusDetails      (trip, passenger, seat count)
│   ├── HotelDetails    (property, dates, guests)
│   ├── HandymanDetails (category, address, schedule)
│   ├── NannyDetails    (care type, address, schedule)
│   └── AgentDetails    (request, assignment, confirmation policy)
├── PaymentMethodSelector
│   ├── EataPayWallet
│   ├── MTNMoMo
│   ├── OrangeMoney
│   └── ApprovedP2POption
├── FeeBreakdown
├── ConfirmationStep
├── ProcessingState
├── SuccessReceipt
└── FailureRetryState
```

The shared orchestration hook should normalize the request into a `CheckoutIntent`, create or reserve the service record, create the payment request, wait for authoritative payment status, and then finalize the service. Each vertical should provide a small adapter rather than adding another branch to the main page.

### Proposed checkout states

Every vertical should support explicit loading, validation error, payment-pending, gateway failure, service-creation failure, successful receipt, and retry states. The primary CTA should always show the final XAF amount and any fee before confirmation. A retry must reuse the same intent safely or create a new idempotency key; it must never duplicate a booking or debit.

The first redesign should support wallet, MTN MoMo, and Orange Money where operationally available. Internal P2P funding or splitting should be introduced only after the P2P ledger rules are approved. Direct mobile-money payout is a wallet-out operation and should not be presented as a checkout payment method unless there is a confirmed business case.

## Workstream 4 — Bus Seat Map and Accessibility Gap Audit

### Bus seat-map gaps found

The current reusable seat map at `src/components/bus/seat-map.tsx` has visual states for available, booked, pending, selected, and disabled seats. The current implementation does not encode wheelchair-accessible metadata, does not provide a complete seat-map label/description for screen readers, and relies mostly on native button focus without a documented keyboard model. Reserved-but-pending should be differentiated from an ordinary pending state if the booking backend treats them differently.

The proposed seat states are **available, selected, occupied, reserved-pending, unavailable, and accessible**. Each seat must be a minimum 44×44 CSS pixels on touch layouts, expose a meaningful accessible name such as “Seat 12, available” or “Seat 4, wheelchair accessible,” provide visible focus styling, and support keyboard movement or a clearly documented tab sequence. A legend must not rely on color alone; every state needs text, iconography, or a pattern distinction.

### Preliminary accessibility audit of the five requested flows

| Flow | Current strengths | Gaps requiring implementation review |
|---|---|---|
| Bus | Native interactive controls and existing seat states. | Missing complete ARIA model, accessible-seat metadata, robust keyboard navigation, non-color legend, and consistent focus/44px touch validation. |
| Agency | Existing forms and partner booking screens are present. | Needs a page-by-page pass for labels, validation association, focus order, error announcement, image alternatives, and touch targets. |
| Nanny | Existing cards and request actions use semantic buttons/links in places. | Needs explicit field-to-error associations, schedule/date input labeling, contrast review, and confirmation-state announcements. |
| Handyman | Existing category cards and action buttons provide a basic semantic structure. | Needs form labeling, request attachment alternatives, status announcements, focus states, and touch-target audit. |
| Hotel | Search, filter chips, cards, and booking controls are present. | Needs keyboard filter operation, visible selected states, image alt-text review, dialog/favorite labeling, date-picker accessibility, and contrast validation. |

This is a preliminary source audit, not a claim of WCAG conformance. The next implementation pass should test each flow with keyboard-only navigation, screen-reader labels, zoom/reflow, contrast tooling, and mobile touch-target measurement before fixes are marked complete.

## Required sign-off decisions

Please approve or revise the following before production implementation begins:

1. **Games:** approve the five proposed games, or replace any game concept. Confirm whether generated public handles such as `Player-7K4M` are acceptable for leaderboards.
2. **Games limits:** approve the proposed daily caps or specify different limits.
3. **Payments:** confirm that the EataPay provider supports the payout/disbursement contract behind `/api/payments/deposit`, including MTN/Orange destination numbers and webhook/reversal behavior.
4. **Payments limits:** approve or revise the proposed XAF transaction and daily caps, and confirm the 3% internal-transfer fee policy.
5. **Checkout:** approve the shared `CheckoutShell` plus vertical-adapter structure and confirm whether internal P2P should appear in checkout at launch.
6. **Accessibility:** approve the proposed seat-state taxonomy and the preliminary audit scope across bus, agency, nanny, handyman, and hotel flows.

No production code should be written for these four workstreams until these decisions are confirmed.

## Internal references

- [`ARCHITECTURE.md`](../ARCHITECTURE.md)
- [`src/lib/mesomb-client.ts`](../src/lib/mesomb-client.ts)
- [`src/app/checkout/page.tsx`](../src/app/checkout/page.tsx)
- [`src/app/profile/wallet/send/page.tsx`](../src/app/profile/wallet/send/page.tsx)
- [`src/lib/games-policy.ts`](../src/lib/games-policy.ts)
- [`src/app/games/page.tsx`](../src/app/games/page.tsx)
- [`src/components/bus/seat-map.tsx`](../src/components/bus/seat-map.tsx)
- [`src/app/hotels/page.tsx`](../src/app/hotels/page.tsx)
