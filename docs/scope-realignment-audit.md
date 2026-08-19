# EataLyft Scope Realignment Audit

**Status:** Review required before application-code changes

**Repository:** `eatalyftdev/studio`

**Prepared:** 2026-08-18

> This is an audit and migration proposal only. No roles, routes, tables, auth/session code, or dispatch logic have been deleted or disabled by this document.

## 1. Scope decision proposed

The proposed active core is bus tickets, hotels, payments, role-based panels, handyman services, nanny services, and a new non-monetary loyalty and games section. Food delivery, rides, and parcel delivery should be deactivated only in their **driver-fulfilled** forms. Delivery and shopping should remain available through the Agent role using an assignment workflow rather than an assumed driver-dispatch workflow.

The existing Firebase Auth and custom session architecture remains protected. Supabase remains payment-only, and the existing Firestore, soft-delete, RLS, and feature-toggle conventions remain the source of truth.

## 2. Role audit

| Current role or role-like area | Proposed classification | Reason and migration treatment |
|---|---|---|
| Customer / User / Rider | **Active** | Required for bus, hotel, handyman, nanny, payments, shopping, agent delivery requests, and rewards. Existing rider data must remain intact. |
| Bus agency / operator / station | **Active** | Flagship bus-ticket workflow, seat management, fleet/trip management, and operator panel. |
| Hotel manager / owner | **Active** | Hotel listing, property management, booking, and settlement workflows. |
| Handyman | **Active** | Service listings, booking, verification, profile, wallet, and role dashboard. |
| Nanny | **Active** | Structurally parallel to handyman: listing, booking, verification, profile, wallet, and dashboard. |
| Agent / delivery agent | **Retained under Agent** | Continues delivery and shopping fulfillment. The role must be distinguished from Driver and should use request → assign → fulfill → confirm unless live location is explicitly approved. |
| Driver / rider driver | **Deactivated for driver-based food, ride, and parcel flows** | Existing driver records and routes remain intact, but new driver signup and driver-fulfilled vertical matching should be feature-gated. Existing drivers should see a paused/inactive state. |
| Vendor / restaurant / shop | **Retained only where needed for agent-fulfilled shopping or active commerce** | Vendor data must not be removed. Food delivery as a driver vertical is paused, but vendor ordering or shopping should remain available only where the Agent flow supports it. |
| Admin / super-admin | **Active** | Required for configuration, feature flags, permissions, health, payment, moderation, and migration controls. |
| Dispatcher / dispatch operations | **Deactivated for driver matching; retained for approved agent assignment operations** | Driver GPS matching should be gated. A simpler agent assignment queue may remain. |
| Influencer / creator / ledger / staff / station support | **Review / ambiguous** | These areas are not explicitly listed in the new core. Keep all routes and data intact until business ownership confirms whether they support active acquisition, bus operations, hotel growth, or finance. |

## 3. Route and panel audit

### Active routes and panels

| Area | Routes or panels identified | Proposed action |
|---|---|---|
| Bus | `/bus`, `/services/bus`, `/agency/*`, `/station/*`, customer bus booking and trip routes | Keep functional. Confirm seat inventory, wallet, booking, operator, and station permissions. |
| Hotels | `/hotels`, `/hotel/*`, `/services/hotel`, hotel login/signup/dashboard/profile/booking routes | Keep functional. Confirm manager ownership boundaries and booking settlement. |
| Handyman | `/handyman/*`, `/services/handyman`, handyman login/signup/dashboard/profile/history/wallet routes | Keep functional. |
| Nanny | `/nanny/*`, `/services/nanny`, nanny login/signup/dashboard/profile/history/wallet routes | Keep functional and align with handyman verification patterns. |
| Payments | `/api/payments/*`, wallet and payment-method routes, MeSomb/EataPay integration | Keep functional across all active verticals and agent-fulfilled orders. Preserve gateway-blocked safety behavior. |
| Admin | `/admin/*`, settings, modules, system, SEO, app config, app screens, health, env-vars | Keep functional. Add explicit scope controls and audit visibility. |
| Customer | `/user/*`, `/profile/*`, `/services/*`, `/track/*`, support and notifications | Keep functional for active services and agent requests. |
| Agent | `/agent/*`, agent login/signup/dashboard/order/history/payout/wallet/profile routes | Keep and extend for request → assign → fulfill → confirm. |

### Driver-based routes to gate, not delete

| Area | Examples | Proposed action |
|---|---|---|
| Rides | `/ride`, ride request/accept/complete routes, driver ride and map panels | Add a `rides` module toggle. When disabled, public booking should show a paused state and driver matching should not create new assignments. Preserve existing data. |
| Food delivery | `/food`, `/services/food`, vendor order paths, driver food dispatch | Add a `food_driver_fulfillment` toggle. Food/vendor data remains intact. Route behavior should distinguish agent shopping/delivery from paused driver fulfillment. |
| Parcel driver fulfillment | `/parcel`, `/services/parcel`, parcel dispatch and driver delivery paths | Add a `parcel_driver_fulfillment` toggle. Existing tracking/history remains readable; new driver assignments are blocked while Agent fulfillment can remain available. |
| Driver role | `/driver/login`, `/driver/signup`, driver dashboards, driver wallet/history/map | Do not delete. New driver onboarding and driver-fulfilled assignment actions should show an inactive/paused state when the relevant toggles are off. |

### Ambiguous routes requiring confirmation

The following routes should not be changed until ownership is confirmed: `/travel`, `/services/travel`, `/realty`, `/shop`, `/creator`, `/influencer`, `/ledger`, `/staff`, and any agency or dispatcher routes that may support bus operations. They may be supporting features, future verticals, or legacy surfaces.

## 4. Feature-toggle plan

The preferred implementation is a server- and client-readable modules configuration rather than hard-coded route deletion. The existing admin modules/settings surfaces and remote-config conventions should be extended with scoped toggles:

| Toggle | Default proposal | Scope |
|---|---:|---|
| `bus_booking` | `true` | Bus booking, seat management, bus wallet, operator panels. |
| `hotel_booking` | `true` | Hotel listings, manager panel, bookings. |
| `payments` | `true` | Payment initiation, status, wallet, settlement. |
| `handyman` | `true` | Handyman listings and booking. |
| `nanny` | `true` | Nanny listings and booking. |
| `agent_delivery` | `true` | Agent request, assignment, fulfillment, confirmation. |
| `agent_shopping` | `true` | Shopping/order flows fulfilled by Agents. |
| `games_rewards` | `false` until approved | Non-monetary loyalty points, spins, streaks, and reward redemption. |
| `driver_rides` | `false` | Driver-based ride matching and new ride fulfillment. |
| `driver_food_delivery` | `false` | Driver-based food fulfillment. |
| `driver_parcel_delivery` | `false` | Driver-based parcel fulfillment. |

When a module is disabled, public routes should render a clear paused/coming-soon state, API routes should return a structured `MODULE_DISABLED` response, and existing records should remain readable. Admins should be able to re-enable a module without a rebuild, subject to audit logging.

## 5. Agent role proposal

The Agent is a fulfillment operator rather than a driver-matching identity. The first implementation should use a simple request → assign → fulfill → confirm workflow. Agent records may reuse the existing `delivery_agents` collection and role plumbing if its permissions can be separated from driver permissions without changing existing data. A new collection should be avoided unless the existing model cannot support assignment status, service area, availability, verification, payout, and proof-of-completion fields.

The open product decision is whether Agents require live location tracking. This audit recommends **no real-time driver-style GPS matching in the first phase**. The system can retain location fields for service-area eligibility and optional status updates, while assignments are explicitly accepted and confirmed.

## 6. Games and loyalty proposal

The games section must be strictly non-monetary. A safe first scope is points and streaks awarded for completed bus-ticket or hotel purchases, a spin-to-win mechanic that produces discount codes or in-app service credits, and a reward redemption ledger that cannot be cashed out or transferred.

The proposed data model is `loyalty_accounts`, `loyalty_events`, `reward_catalog`, `reward_redemptions`, and `game_sessions`. All point changes should be append-only events with a reason, source transaction, expiry, and audit actor. No cash-in, cash-out, wagering, peer-to-peer transfer, or purchasable chance should be implemented. Any mechanic that introduces paid chance or cash-equivalent withdrawal must be reviewed before development because it could be interpreted as gambling.

## 7. Panel changes proposed

The Admin panel should expose module toggles, active vertical health, agent assignment configuration, and games safety settings. The Customer panel should prioritize bus, hotel, handyman, nanny, payments, support, and agent delivery/shopping. The Agent panel should expose only assigned requests, availability, fulfillment status, proof of completion, and payout history. The Driver panel should show an inactive state for paused driver verticals rather than broken routes. Bus operators and hotel managers should retain only their relevant operational panels. Handyman and Nanny panels should follow the same verification and booking structure.

## 8. Payment audit

The existing MeSomb/EataPay integration should remain the single payment bridge for bus tickets, hotel bookings, handyman and nanny bookings, Agent-fulfilled deliveries and shopping, and any non-monetary games reward redemption that requires a service settlement. Payment requests must continue to use integer XAF values, structured gateway errors, idempotent references, and webhook-confirmed status. Games must not introduce cash settlement or a wallet payout path.

## 9. Required decisions before implementation

1. Confirm whether Agents need live location tracking or only service-area eligibility and assignment status.
2. Confirm whether Vendor/Shop remains active for Agent-fulfilled shopping and which routes should be exposed.
3. Confirm the status of Travel, Realty, Influencer/Creator, Ledger, Staff, and Dispatcher surfaces.
4. Approve the proposed default module-toggle states.
5. Confirm the loyalty reward policy, especially whether service credits are permitted and whether they expire.
6. Confirm that all games remain free-to-play, non-transferable, non-cashable, and non-wagering.

## 10. Implementation gate

No role, route, table, or dispatch implementation should be removed until the decisions above are approved. After approval, the implementation should proceed in small commits: first toggle infrastructure and paused states, then Agent fulfillment, then panel navigation, then games/rewards, then payment coverage and integration tests.
