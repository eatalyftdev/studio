# EataLyft Technologies – Next.js Super App

## Overview
A multi-service platform (food, ride, hotel, parcel, travel, etc.) built with Next.js 15, Firebase, and Google Genkit AI. Migrated from Vercel.

## Recent Changes (April 2026 — Bus Commission, Fees & Agency Management System)
**Six-module overhaul of the bus revenue stack** — replaces the legacy hardcoded `500 XAF` booking fee + `5%` sub-agent commission with a fully-configurable, multi-level pricing engine.

### New files
- **`src/lib/bus/pricing.ts`** — Pure pricing/commission engine (`loadBusConfigAdmin`, `calculateBusBreakdown`, `mergeBusConfig`, `DEFAULT_BUS_CONFIG`). Returns per-seat + per-booking totals split into `platformEarning` / `agencyEarning` / `subAgentEarning`. Validates that agency% + sub-agent% ≤ 100. Supports route overrides + peak multiplier.
- **`src/app/admin/settings/bus/page.tsx`** — Central pricing console (`/admin/settings/bus`). Persists to `system/settings/bus/config`. Mirrors the parcel-settings UX (react-hook-form + zod + sticky save dock + live two-scenario preview).
- **`src/app/admin/analytics/bus/page.tsx`** — Bus revenue analytics dashboard (`/admin/analytics/bus`). Aggregates per-ticket breakdown snapshots into KPIs, distribution bar, top-10 agencies, top-10 routes, top-10 sub-agents. Time-range filter (7d/30d/90d/all).
- **`src/app/agency/sub-agents/page.tsx`** — Agency-side sub-agent management (`/agency/sub-agents`). Filters `users` by `role==sub_agent` AND `managedAgencyId==<manager>` so agency owners only see their own roster. Per-agent ticket count + commission earnings rolled up from the `bus` collection. Reuses the existing `/api/agency/create-sub-manager` API.

### Modified files
- **`src/app/api/bus/book-trip/route.ts`** — Now loads central config and runs `calculateBusBreakdown`. Each ticket persists a full snapshot: `{ basePrice, fee, totalCharge, platformEarning, agencyEarning, subAgentEarning, breakdownVersion: 1, agencyName, subAgentId, subAgentName, appliedPeak }`. Wallet flow now credits the agency wallet with `agencyShareTotal` (post sub-agent deduction) instead of the full fare — sub-agent commission now comes out of the agency's share, not the platform's. Audit log includes the breakdown totals.
- **`src/components/agency/agency-nav.tsx`** — Adds an "Agents" tab (managers only) linking to `/agency/sub-agents`.
- **`src/app/admin/layout.tsx`** — Adds "Bus Pricing" + "Bus Analytics" links under Core Infrastructure.

### Data contract — per-ticket snapshot fields (`bus` collection)
Every new ticket carries an immutable financial breakdown. Older tickets keep their existing shape (analytics gracefully ignores missing fields). The default config (set via `DEFAULT_BUS_CONFIG`) preserves the legacy economics: `platformFee = 500 XAF/seat` (fixed), `agencyCommission = 95%`, `subAgentCommission = 5%`.

---

## Recent Changes (April 2026 — Native mobile Hotels)
- **Mobile customer hotel discovery** (`mobile/customer/app/hotel/index.tsx`): replaced the web-redirect stub with a full native screen. Header shows "Welcome to: EataLyft, {firstName}!" with notification bell + avatar; rounded search bar with filter button; horizontal **Categories** chips (All / Hotels / Guesthouses / Motels / Resorts / Lodges / Apartments) that filter the listings; **Top towns** carousel (Douala, Yaoundé, Limbe, Kribi, Buea, Bamenda, Bafoussam) — tap to filter by city; **Nearby Listings** count + cards with hero image, save heart, title, distance, address with verified pill, price + "Send request" CTA. Sorts by distance when location is granted, falls back to rating. Uses `useRealtimeCollection<Hotel>` against the `hotels` collection.
- **Hotel detail & booking** (`mobile/customer/app/hotel/[hotelId].tsx`): hero photo carousel, name + verified + rating + category meta, About, Amenities chips with emoji, real-time room list (radio-select from `rooms` where `hotelId == id`, falls back to a single "Standard room" card), date stepper for check-in/check-out, guest stepper, sticky bottom CTA with totals. "Send request" opens a confirmation sheet with the booking summary + payment method picker (Cash / MTN / Orange / Wallet) and writes to Firestore `hotel_bookings`.
- **Unified history extended**: `mobile/customer/app/history/index.tsx` now also reads from `hotel_bookings`, includes a "Hotels" filter chip, and renders bookings with nights · guests · room subtitle, deep-linking back into `/hotel/{hotelId}`.
- **Customer profile** got a new "🏨 Browse Hotels" menu entry pointing at `/hotel/`.
- **Hotel types** added to `mobile/shared/types.ts`: `Hotel`, `HotelCategory`, `Room`, `HotelBooking`.
- **Web hotel profile** (`src/app/hotel/profile/page.tsx`) gained an **Operational Settings** card with Property Category select, City, Default Nightly Rate, Check-in time, Check-out time, and Cancellation Policy — these were the fields the new mobile detail screen expects.
- **Firestore rules** (`firestore.rules`) tightened for hotels:
  - `hotels/{id}`: `create` now requires `id == uid()` (true self-onboarding only).
  - `hotel_bookings`: `create` enforces `userId == uid()` + presence of `hotelId` / `totalAmount` / valid initial status; `get` allows the customer, the hotel owner, and ops staff; `update` allows customer cancellation, hotel-side status changes, and admin/dispatch overrides.

## Recent Changes (April 2026 — Background location, Payouts, UX polish, Unified history)
- **Background location task** (`mobile/shared/backgroundLocation.ts`): registers a TaskManager task that streams driver/agent GPS to Socket.IO **and** writes to RTDB `live_locations/{role}/{uid}` even when the app is backgrounded. Driver and agent online toggles now call `startBackgroundLocation` / `stopBackgroundLocation` and warn the user if "Always" permission is denied. Uses Expo `foregroundService` notification so Android keeps the task alive.
- **Payout requests** (`mobile/shared/payouts.ts`): writes to a new Firestore `payoutRequests` collection (no backend endpoint required). Status enum: `pending | processing | paid | rejected`. The web admin can resolve them.
  - **Driver**: new `mobile/driver/app/payout.tsx` with available balance (lifetime net minus pending+paid), 3 payout methods (MTN/Orange/Bank), quick-amount chips, request history with status pills. Linked from Earnings tab via "💸 Request payout".
  - **Agent**: new `mobile/agent/app/payout.tsx` with same flow, linked from Profile tab.
- **Shared UX components** (`mobile/shared/components/`):
  - `HapticButton` — Pressable with spring scale-down on press + selection/light/medium/heavy haptics.
  - `Skeleton` + `SkeletonRow` — animated opacity loading placeholders.
  - `EmptyState` — branded empty-state with icon/title/subtitle.
- **Cross-service unified history** (`mobile/customer/app/history/`): single timeline that merges rides + food orders + parcels + bus bookings, filterable by service, sorted by date, with totals header and per-item status pills + tap-through to the source detail. Replaces the two stub menu rows on Profile.

## Recent Changes (April 2026 — Mobile Workspace Audit + Bus + Onboarding)
- **`mobile/AUDIT.md`** — full per-app audit (built / partial / missing) covering customer, driver, vendor, agent + integrations.
- **Customer app new screens**:
  - `(auth)/onboarding.tsx` — 3-slide intro shown on first "Get Started".
  - `bus/index.tsx`, `bus/[tripId]/seats.tsx` (real-time `onSnapshot` seat picker, 5-seat max), `bus/checkout.tsx` (passenger + payment + 500 XAF/seat booking fee), `bus/ticket/[bookingId].tsx` (digital ticket + QR via `react-native-qrcode-svg`).
  - `hotel/index.tsx` and `services/index.tsx` — branded "coming soon" stubs that deep-link to the existing web flow.
  - Home tile grid wired: Bus → `/bus/`, Hotels → `/hotel/`, LyftCare → `/services/`.
- **Vendor app**: new 2-step `(auth)/register.tsx` (creates Firebase Auth user + `users/{uid}` doc with `role: 'vendor'` + `vendors/{uid}` doc with `pending_approval`); welcome screen now offers both register and sign-in CTAs.
- **Infra scaffolding for all 4 apps**: `.env.example`, `eas.json` (development / preview / production + `submit` block), `assets/` placeholder PNGs (icon, adaptive-icon, splash, notification-icon, favicon) generated by `scripts/gen-mobile-assets.js`.
- **`mobile/BUILD_DEPLOY_GUIDE.md`** — end-to-end TestFlight + Play Console guide (Apple Dev / Play Console signup, EAS init, FCM JSON placement, build/submit/OTA, troubleshooting, release checklist).
- **`mobile/README.md`** — corrected: the `agent` app is a **delivery agent** app, not an admin console (admin lives in the web `/admin`, `/dispatch`, `/agency` portals).

## Recent Changes (April 2026 — Bus Booking Module v2)
Complete production-ready bus booking module built from scratch:
- **Types** (`src/lib/types/bus.ts`): `BusTrip`, `BusBooking`, `BusSeat`, `UserWallet`, all status enums.
- **Service layer** (`src/lib/services/busService.ts`): `getUpcomingTrips`, `subscribeTripSeats` (real-time onSnapshot), `getTripById`, `getBookingById`, `getUserBookings`, `getTripBookings`, `bookSeats` (Firestore transaction, 5-seat max, wallet deduction), `cancelBooking` (refund to wallet), `confirmMomoBooking`.
- **Zustand store** (`src/store/busStore.ts`): global state for trips, selectedTrip, selectedSeats (5-seat max enforcement), bookings, search filters.
- **Utils** (`src/lib/utils.ts`): `formatXAF`, `formatTripDate`, `formatTime`, `generateSeatGrid` helpers added.
- **Bus listing page** (`/bus`): search by city/date, trip cards, live seat count, "Select Seats" CTA.
- **Seat selection** (`/bus/[tripId]/seats`): real-time seat sync via `onSnapshot`, seat grid, 5-seat max, sticky pricing footer, proceeds to checkout.
- **Checkout** (`/checkout?type=Bus`): passenger name/phone form, cash option removed for bus, calls new `bookSeats` transactional service.
- **Success/ticket** (`/bus/success/[bookingId]`): QR code (qrcode.react), download via html2canvas, share, digital ticket layout.
- **Booking history** (`/history/bus`): grouped Upcoming/Past/Cancelled, card-per-booking.
- **Booking detail** (`/history/bus/[bookingId]`): full ticket, QR, download, cancel with wallet refund.
- **Staff booking** (`/dashboard/bus/trips/[tripId]/book`): real-time seat map + live bookings table, passenger form, wallet/momo payment, success dialog.
- **Packages installed**: `zustand`, `qrcode.react`, `html2canvas`.
- **Zero TypeScript errors** after implementation.

## Recent Changes (April 2026 — Sub-Agent Analytics & Records)
- **`/station/analytics` page (new)**: Personal performance dashboard for `sub_agent` role. Shows lifetime stats (tickets sold, trips served, gross revenue, settled revenue), paid/pending/unpaid breakdown, and **per-trip records** grouped by `tripId`. Each trip card expands to reveal all passengers booked by this agent — with customer name, phone, seat, payment status, payment method, ticket amount, and **copyable customer UID** (or "Walk-in" badge if no UID). Includes a settlement notice clarifying that all funds route to the agency manager's wallet, while this page is the agent's personal record.
- **Query**: `where('agentId', '==', user.uid)` against `bus` collection — filters to ONLY tickets this sub-agent personally booked via `/api/station/book-seat`.
- **Nav updates**: Added "Analytics" / "Stats" link to `StationNav` (mobile bottom nav) and to all 3 station desktop sidebars (`dashboard`, `bookings`, `profile`). Mobile nav renamed "Missions" → "Trips" and "Bookings" → "Stats" (Analytics) to fit the 5-slot floating bar.

## Recent Changes (April 2026 — Production Console Hardening)
- **Null-safe `toLowerCase` across all pages**: Added `|| ''` guards before every `.toLowerCase()` call on Firestore fields that can be undefined (`status`, `type`, `origin`, `destination`, `details`, `id`, `comment`, `userName`, `name`). Affected files: `bus-ticket-view.tsx`, `bus/page.tsx`, `admin-actions.ts`, `parcel/history/page.tsx`, `vendor/orders/page.tsx`, `dispatch/orders/page.tsx`, `hotel/reviews/page.tsx`, `transaction-ledger.tsx`, `invoice-dialog.tsx`.
- **Firestore offline persistence**: `initializeFirestore` now called first (before `getFirestore`) with `localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })` + `experimentalForceLongPolling: true` so pending writes survive network drops and page navigation.
- **Dev-only logs gated**: `"API REQUEST"` log in `api-client.ts` and `[EataSync] Non-operational role` in `use-fcm.ts` now only emit when `NODE_ENV !== 'production'`.

## Recent Changes (April 2026 — Sprint 5: EataBot + Animated Car Branding)
- **Brand assets** copied to `public/`: `eatalyft-car.png` (EataLyft Tesla wrap, used on ride flows) and `eatalyft-bot.png` (EataLyft mascot robot, used on support touchpoints).
- **`<EatalyftBot>`** new reusable component (`src/components/eatalyft-bot.tsx`): floating / inline / hero variants with `bot-float` + `bot-wave` CSS animations, defaults to linking `/profile/support`.
- **`<EatalyftCarLoader>`** new reusable component (`src/components/eatalyft-car-loader.tsx`): renders the branded car with `car-drive` (slides L↔R, flips direction) or `car-cruise` (gentle bob) + animated dashed road. Pure CSS keyframes added to `tailwind.config.ts` (`bot-float`, `bot-wave`, `car-cruise`, `car-drive`, `road-scroll`).
- **Home page** (`ClientHomePage`): EataBot floating widget added bottom-left alongside existing WhatsApp (bottom-right) + Chatway widgets. Tapping opens `/profile/support`.
- **Profile page** (`/profile`): EataBot inline card added under the System Configuration menu — tap takes user to `/profile/support` for tickets.
- **Support page** (`/profile/support`): EataBot hero mascot with rotating dashed rings + "EataBot at your service" caption replaces the small lifebuoy icon.
- **Ride booking** (`/ride/book`): Animated car (`inPlace` cruise) added to top of the tier-selection bottom sheet as brand showcase.
- **Driver search** (`/ride/[rideId]`): Spinner in the searching modal replaced with the full `<EatalyftCarLoader>` (driving across with animated road and "Locating nearest pilot" label). WhatsApp-fallback state still uses the green pulse + chat icon.

## Recent Changes (April 2026 — Sprint 4: Ride Onboarding + Apple-Safe Headers + Esend Branding)
- **Ride onboarding page** (`/ride/page.tsx`) **new**: Full-screen map background with Apple-safe sticky header (avatar + "Your location/city" pill + grid icon). Bottom sheet with "Hello there, [Name]! 👋" greeting and two service cards: **Cars** (active, navigates to `/ride/book`) and **Bikes** (greyed-out with "Soon" badge, shows "Service Coming Soon" toast on tap). Includes "Where are you going?" search bar that forwards the destination to `/ride/book?dropoff=...`.
- **Ride booking flow moved**: Existing ride form (map + autocomplete + ride tiers + promo + payment) relocated from `/ride` to `/ride/book`. The booking page now reads `?dropoff=` from the URL and pre-fills the destination field, and its top floating nav uses `pt-safe` so it clears the iOS notch/dynamic island.
- **Food header Apple-safe**: `/food` header switched from `fixed top-0` to `sticky top-0` with `pt-safe` (mirrors dashboard pattern). Main content `pt-24` → `pt-8` to compensate.
- **Parcel rebranded to Esend**: `/parcel` header now displays "Esend" (italic, primary color) as the brand, replacing the dual "Delivery" + "EATALYFT" combo. `pt-safe` added so it respects the iOS top inset. Colors and the rest of the page design unchanged.

## Recent Changes (April 2026 — Sprint 3: Ticket Registry & Management System)
- **`/api/station/update-ticket` (PATCH)**: New API for editing bus tickets. Validates seat conflicts (no double-booking), supports seat/passenger/payment/booking status edits, soft-delete (`deleted: true`), updates trip `bookedSeats`/`pendingSeats` arrays atomically, writes immutable `ticketAuditLogs` entries on every change.
- **`/api/station/book-seat` enhanced**: Now writes `bookingStatus`, `agencyManagerId`, `deleted: false`, `updatedAt` fields on ticket creation. Writes a `CREATE` audit log entry into `ticketAuditLogs` collection.
- **`/api/agency/stations` station↔hub sync**: POST now auto-creates a matching `officeHubs` entry in the agency doc via `FieldValue.arrayUnion`, linking every station to an office hub automatically.
- **`ticketAuditLogs` collection**: New Firestore collection. Every ticket operation (CREATE/EDIT/STATUS_CHANGE/DELETE) writes an immutable audit entry with: ticketId, tripId, agencyId, stationId, actionType, performedBy, performedByRole, changes (old→new), timestamp, customerName.
- **Station Bookings page** (`/station/bookings`) **rebuilt**: Full inline edit per ticket (passenger name, phone, seat number, payment status, booking status). Expandable audit timeline per ticket. Payment + booking status filter tabs. Soft-delete with confirmation dialog.
- **Agency Ticket Registry** (`/agency/tickets`) **new page**: Global manager view of all tickets across all stations. Filter panel (station, trip, agent, payment, booking, date range). Inline manager-override editing for any ticket. Per-ticket audit timeline. Global "Agency Audit Log" dialog with all `ticketAuditLogs` filterable by station, agent, date. Soft-delete. Stats bar (total, paid, revenue).
- **Agency nav**: Added "Tickets" (`/agency/tickets`) nav item to mobile bottom nav and desktop sidebar.
- **Agency Profile** (`/agency/profile`) **enhanced**: New "Ticket Registry" menu node linking to `/agency/tickets`. "Station Office Hubs" section showing every station with ticket count and revenue per station. "Recent Audit Activity" timeline showing last 20 audit events with expand/collapse. Both sections auto-populate from live Firestore data.
- **`socket.io-client` installed**: Was listed in package.json but not in node_modules — installed to fix compilation errors across all agency pages.

## Recent Changes (April 2026 — Sprint 3)
- **Transactional Email System (event-driven)**: New `src/lib/mail/triggers.ts` exposes 5 typed dispatchers — `triggerRideBooked`, `triggerFoodOrdered`, `triggerParcelCreated`, `triggerBusTicketBooked`, `triggerWalletFunded`. Each validates required fields + email format + payment status, sends via Mailgun with proper sender mapping (`eatapay@` for wallet, `noreply@` for the rest), and returns `{ success, skipped }`. All sends logged to Firestore `email_logs`.
- **Branded Email Templates**: 5 new templates added to `src/lib/mail/templates.ts` using existing `baseLayout` (red `#f20d0d` + dark `#1c2434` brand colors, mobile-responsive).
- **QR Code in Bus Tickets**: `src/lib/mail/qr.ts` generates base64-encoded PNG QR codes embedded directly in bus ticket emails (no external hosting). Payload is structured JSON `{ v:1, type:'eatalyft-bus-ticket', bid, ref, pax, seat, dep, from, to }` for scanner validation. Uses `qrcode` npm package.
- **Email Trigger API**: `POST /api/email/triggers` (event + payload) for any caller, `GET` returns full schema reference. Dev helper at `/api/email/triggers/samples` lists samples and supports one-click test fire with optional recipient override.
- **Booking Endpoint Wiring**: All 5 triggers wired non-blocking (fire-and-forget with `.catch()` logging) into:
  - `/api/rides/accept` → `triggerRideBooked` after driver accepts (Firebase fallback path)
  - `/api/services/parcel/create` → `triggerParcelCreated` after parcel doc created
  - `/api/services/food/create` → `triggerFoodOrdered` for both upstream microservice and Firebase fallback paths
  - `/api/bus/book-trip` → `triggerBusTicketBooked` after ticket transaction commits (works for wallet payments immediately; momo flow gets confirmed status)
  - `/api/webhook/mesomb` → `triggerWalletFunded` post-commit on successful TOPUP transactions
- **WebSocket Engine v3.0**: Rewrote `server/websocket.js` + `.ts` with trip/chat/order rooms, `job:assigned` dispatch relay, partner online/offline for all service roles, `module:update→system_update` bridge, 1s location rate-limit, `/internal/emit` with userId shortcut + proximity targeting, `/internal/stats` endpoint.

## Recent Changes (April 2026 — Sprint 2)
- **Agency Wallet Crediting**: On every bus ticket paid via wallet, the trip's `agencyId` is fetched and the fare amount is credited to the agency's Firestore wallet (`wallets/{agencyId}`) and user doc (`users/{agencyId}.wallet.balance`) within the same Firestore transaction. A `ticket_sale` credit transaction is recorded under `users/{agencyId}/transactions/`. Bus ticket docs now store `agencyId`, `stationId`, `stationName`.
- **Trip Completion Email**: `/api/trips/update-status` now dispatches `templates.tripCompleted` email to all non-cancelled passengers when status → `completed`, and `templates.tripCancelled` when status → `cancelled`. Both templates added to `src/lib/mail/templates.ts`.
- **Timestamps**: `inProgressAt`, `completedAt`, `cancelledAt` server timestamps written to trip doc on status transitions.
- **Auto-Complete Route**: `POST /api/trips/auto-complete` (auth via `x-internal-secret: WEBSOCKET_SECRET`) finds all `in_progress` trips with `inProgressAt` ≤ 6 hours ago and bulk-completes them, sending FCM push + emails to passengers.
- **WebSocket Auto-Complete**: `server/websocket.js` calls `/api/trips/auto-complete` every 30 minutes via `setInterval`, also once 5 s after startup.
- **Station Dashboard — Complete Action**: STATUS_ACTIONS now includes `completed` (only shown for `in_progress` trips). `actionableTrips` now includes `in_progress` trips. Toast label updated.
- **Station Trips List — Inline Controls**: Each trip card in `/station/trips` shows "Complete" (for `in_progress`) and "Cancel" (for `scheduled`/`boarding`/`in_progress`) inline buttons that call `update-status`.
- **Agency Trips — Status Controls**: Dropdown menu in `/agency/trips` now has "Mark Departed", "Mark Completed", and "Cancel Trip" items with context-aware visibility and spinner feedback.
- **Agency Stations Page**: New page `/agency/stations` lists all `sub_agent` users under the agency with stats (total/active/pending), manager info, and quick links to trips/manage. Role-guard redirects non-managers.
- **Agency Nav — Stations Link**: `MapPin / Stations` nav item added to agency bottom nav (manager only), linking to `/agency/stations`.

## Recent Changes (April 2026 — Sprint 1)
- **WebSocket Engine**: Standalone Socket.IO server at `server/websocket.js` running on port 3001 via `npm run websocket`. Role-based rooms, notification relay, location broadcasting, ride/order/parcel event channels. SocketProvider integrated into `src/app/layout.tsx`.
- **Firebase Email Links**: Added `safeHref()` helper in `src/lib/mail/templates.ts` to properly encode `&` → `&amp;` in all email `href` attributes. Password reset email now also shows a plain-text fallback URL below the button.
- **Admin → Stations**: Full CRUD management page at `/admin/management/stations` (name, city, address, type, status, amenities, phone, search/filter, stats).
- **Admin Sidebar**: Stations link added to admin layout sidebar.
- **Bus Fare Fix**: Bus checkout now charges `fare + 500 × seatCount` with no platform tax. New "Booking Fee" line item shown in checkout.
- **Agencies CRUD**: `createAgencyAction` now persists full agency data and creates agency manager's Firestore user doc with `role: 'agency_manager'` + `managedAgencyId`. Default status `pending` / `isVerified: false`.
- **Dashboard**: Removed "ACTIVE CORRIDORS" / `<LiveMissions />` section from `/dashboard/page.tsx`.

## Travel Agency Manager Portal

### Role Hierarchy
- **`agency_manager`** — Full agency control (trips, fleet, sub-accounts, wallet, analytics)
- **`sub_agent`** — Station-level access. Has `managedAgencyId` + `stationName` fields in `users/{uid}`

### Agency Portal Routes (`/agency/*`)
| Route | Access | Description |
|---|---|---|
| `/agency/dashboard` | agency_manager | Overview: trips, fleet stats, revenue |
| `/agency/sub-accounts` | agency_manager | Create/manage station sub-managers (direct or invite) |
| `/agency/stations` | agency_manager | Full station listing with stats, manager info, quick actions |
| `/agency/trips` | agency_manager | Trip list + schedule new missions |
| `/agency/trips/new` | agency_manager | Schedule new bus mission |
| `/agency/scan` | agency_manager | Ticket scanner with real jsQR decoding + check-in |
| `/agency/fleet` | agency_manager | Fleet/vehicle registry |
| `/agency/wallet` | agency_manager | Financial ledger |
| `/agency/profile` | agency_manager | Profile & settings |
| `/agency/hubs` | agency_manager | Office hub management |
| `/agency/intelligence` | agency_manager | Document upload |
| `/agency/tickets` | agency_manager | Global ticket registry — all bookings across all stations, inline edit, audit log, filters |

### Station Manager Portal Routes (`/station/*`) — dedicated sub_agent app
| Route | Access | Description |
|---|---|---|
| `/signup/station/login` | public | Dedicated login page for station managers |
| `/station/dashboard` | sub_agent | Station overview: agency banner, stats, recent trips |
| `/station/trips` | sub_agent | All trips for the managed agency |
| `/station/scan` | sub_agent | Ticket scanner (reuses `/api/agency/validate-ticket`) |
| `/station/bookings` | sub_agent | All bus bookings with search + filter |
| `/station/profile` | sub_agent | Personal profile editor |

**Login routing logic** (in `/signup/agency/login`):
- Checks `users/{uid}.role` first
- `sub_agent` → redirects to `/station/dashboard`
- `agency_manager` → redirects to `/agency/dashboard`
- Fallback: checks `agencies/{uid}` doc (owner uid == agencyId)

### Sub-Manager Invite System
- Agency manager creates account at `/agency/sub-accounts` via:
  - **Direct**: API creates Firebase Auth + `users/{uid}` doc with `role: sub_agent`, `managedAgencyId`, `stationName`
  - **Invite link**: stored in `agencyInvites/{id}`, joinable via `/signup/agency/join?invite={id}`
- Both paths write `users/{uid}` with `role: 'sub_agent'`, `managedAgencyId`, `stationName`
- Login at `/signup/station/login` or `/signup/agency/login` (both work)

### Ticket Validation
- Real QR code scanning via `jsqr@1.4.0` (dynamic import to avoid SSR issues)
- Camera: environment-facing, canvas frame extraction, jsQR per-frame decode
- Manual fallback: paste Ticket ID
- Check-in writes `checkedIn: true`, `checkedInAt`, `checkedInBy` to `bus/{ticketId}`
- Audit log written to `auditLogs` collection on each scan

### Admin Travel Analytics (`/admin/management/travel`)
- Replaced "coming soon" placeholder with full analytics dashboard
- Shows: total revenue, bookings, active trips, agency count
- Trip table with search, status management, seat map viewer
- Agency list with verification status

## Admin Control Center — Recent Additions

### New Admin Pages (Core Infrastructure sidebar group)
| Route | Description |
|---|---|
| `/admin/settings/env-manager` | Environment Variables Manager — view system vars (read-only), create/edit/delete custom Firestore-backed vars, categorized by SYSTEM/AUTH/PAYMENTS/THIRD_PARTY/SERVICES |
| `/admin/settings/integrations` | Integrations Manager — manage API keys, webhooks and endpoints for Flutterwave, Google Maps, Mailgun, Twilio, AWS S3; test connection via health-check proxy |
| `/admin/settings/jobs` | System Jobs — manually trigger and monitor 5 background cron jobs (stale rides, stale food, driver sync, payment reconciliation, notification queue); execution history from Firestore |
| `/admin/settings/health` | System Health — add/edit/delete service health check URLs, real-time ping via `/api/admin/health-check`, status dashboard (Healthy/Degraded/Down), persisted in Firestore |

### Bug Fixes
- **Payment URL Fix** (`src/lib/payment.ts`): `initiateRailwayPayment` previously constructed an absolute URL using `NEXT_PUBLIC_APP_URL || http://localhost:PORT`, which breaks in production. Fixed to use relative path `/api/payments/initiate`, which works correctly client-side in all environments.
- **Handyman/Nanny Logout Bug** (`src/app/dashboard/page.tsx`): Dashboard role-check called `signOut()` when a user's Firestore document couldn't be found — causing logged-in users to be forcibly signed out if there was a temporary Firestore read failure or the profile was incomplete. Fixed to redirect to `/signup` without signing out, preserving the auth session.

## Security — Logout & Session Control

### Centralized Logout (`src/lib/logout.ts`)
Single `performLogout(auth, loginPath?)` function called from every logout button across all roles. It:
- Wipes all admin localStorage cache keys synchronously
- Calls `destroySocket()` to kill the WebSocket connection
- Broadcasts `LOGOUT` on `BroadcastChannel('eatalyft-session')` so all open tabs log out simultaneously
- Calls Firebase `signOut()` asynchronously
- Uses `window.history.replaceState()` + `window.location.replace()` so the back-button cannot return to an authenticated page

### Multi-Tab Sync (`src/components/LogoutSyncListener.tsx`)
Mounted once in root `layout.tsx`. Listens for the `LOGOUT` BroadcastChannel message and replicates the full session cleanup + redirect in every other open tab.

### Back-Button & Cache Protection (`src/middleware.ts`)
Next.js Edge Middleware sets `Cache-Control: no-store, no-cache, must-revalidate` + `Pragma: no-cache` on all protected routes (`/admin`, `/driver`, `/agent`, `/vendor`, `/dispatch`, `/agency`, `/hotel`, `/handyman`, `/nanny`, `/influencer`, `/dashboard`, `/profile`, `/ledger`). This prevents the browser from restoring authenticated pages from the back-forward cache after logout.

### Permission Gate Enhancements (`src/components/PermissionGate.tsx`)
- Initial dialog now includes a "Not now" dismiss option
- After requesting permissions, if any are denied a second dialog appears explaining which permissions were blocked with browser-specific re-enable instructions (Chrome/Firefox/Safari/Edge)

### Call Site Coverage
All `handleLogout` handlers (11 files) now call `performLogout()` instead of raw `signOut()`:
- Admin: `layout.tsx`, `profile/page.tsx`
- Driver: `layout.tsx`
- Agent: `profile/page.tsx`, `pending/page.tsx`
- Vendor: `profile/page.tsx`
- Agency: `profile/page.tsx`
- Influencer: `profile/page.tsx`
- Nanny: `profile/page.tsx`
- General: `profile/page.tsx`, `components/header.tsx`

## Environment Variables
All configuration is loaded from environment variables — nothing sensitive is hardcoded. See `.env.example` for the full reference of required variables.

Key variable groups:
- `NEXT_PUBLIC_FIREBASE_*` — Firebase client SDK config (public, set in Replit env vars)
- `FB_PROJECT_ID / FB_CLIENT_EMAIL / FB_PRIVATE_KEY` — Firebase Admin SDK (secrets)
- `GEMINI_API_KEY` — Google AI / Genkit (secret)
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` — Google Maps (public)
- `ADMIN_UID / SUPER_ADMIN_EMAIL` — Platform admin identity (env vars)
- `WEBSOCKET_SECRET` — WebSocket engine auth (env var)
- `RIDE_API_URL / PARCEL_API_URL / FOOD_API_URL` — Railway microservice URLs (env vars)
- `AWS_*` — S3 file storage (secrets)
- `TWILIO_*` — WhatsApp notifications (secrets)

## Messaging & Chat System

Production-grade WhatsApp-like messaging system tied to mission lifecycle.

### Architecture
- **Real-time delivery**: Socket.IO WebSocket (`chat:message`, `chat:typing`, `chat:join`, `chat:leave` events)
- **Persistence**: Firestore `chats/{chatId}/messages` subcollection with `onSnapshot` listeners
- **Push notifications**: FCM via `src/ai/flows/chat-flow.ts` for offline users (multi-token, all role collections)
- **Online presence**: `src/hooks/use-online-status.ts` — writes `onlineStatus`/`lastSeen` to Firestore on mount/unmount/visibility/network change, integrated globally in `SocketProvider`

### Key Files
| File | Purpose |
|---|---|
| `server/websocket.ts` | WebSocket engine — `chat:message`, `chat:typing`, `chat:join/leave`, `sendNotification` |
| `src/lib/socket.ts` | Client-side Socket.IO singleton with env-aware URL detection |
| `src/context/socket-context.tsx` | Socket lifecycle + mission event handlers + presence via `useOnlineStatus` |
| `src/hooks/use-mission-chat.ts` | Creates/resolves `chats` doc for any mission type; initializes `unreadCounts` map |
| `src/hooks/use-chat-inbox.ts` | Queries all conversations for current user, exposes `useTotalUnreadCount()` |
| `src/hooks/use-online-status.ts` | Persists presence to all role collections with 5-minute TTL and event listeners |
| `src/app/chat/page.tsx` | Chat inbox — conversation list with unread badges, search, last message |
| `src/app/chat/[chatId]/page.tsx` | Full chat UI — typing indicators, read receipts, quick replies, Finish Task |
| `src/app/admin/management/chat-monitor/page.tsx` | Admin oversight panel — all conversations, live stats, service filters |
| `src/ai/flows/chat-flow.ts` | FCM push notification flow for new chat messages |
| `firestore.rules` | RBAC security rules including immutable message enforcement |

### Chat Data Schema (Firestore: `chats/{chatId}`)
```
{
  participants: string[],           // uids of all participants (immutable after create)
  participantsData: {               // cached profile data
    [uid]: { name, avatarUrl, role }
  },
  lastMessage: { text, senderId, timestamp },
  unreadCounts: { [uid]: number },  // per-user unread message count
  updatedAt: timestamp,
  createdAt: timestamp,
  rideId? | parcelId? | foodOrderId? | handymanJobId? | nannyJobId?
}
```

### Messages Subcollection (`chats/{chatId}/messages/{msgId}`)
```
{ senderId, text, timestamp, read: boolean }
```
Messages are **immutable** (Firestore rules enforce senderId/text/timestamp cannot be changed after creation). Only `read` field can be updated by participants for read receipts.

### Unread Count Flow
1. **Send**: `unreadCounts.{recipientId}` incremented by 1 in chat doc
2. **Open chat**: batch-mark all unread messages as `read: true` + reset `unreadCounts.{myUid}` to 0
3. **Inbox**: `useChatInbox` queries by `participants array-contains uid` — badge from `unreadCounts`

### Security Rules (RBAC)
- Participants only: read/write messages in chats they belong to
- `participants` array immutable after creation (prevents privilege escalation)
- Message content immutable (no text/senderId edits — only `read` field update allowed)
- Admin/Dispatch/Accountant: read all conversations
- Super Admin: full delete access

## Financial & Commission System

The platform uses a centralized commission engine with admin-configurable rates stored in Firestore. Rates fall back to hardcoded defaults if not configured.

### Key Files
- **`src/lib/commission-engine.ts`** — Pure utility: `CommissionRate`, `CommissionResult` types; `calculateCommission()`, `calculatePartnerYield()`, `formatCommissionRate()` functions; `DEFAULT_COMMISSION_RATES` defaults
- **`src/lib/commission-loader.ts`** — Server-side rate loader (uses Firebase Admin SDK); reads from `system/settings/commissions/rates`; 5-minute in-memory cache; falls back to defaults on error; `invalidateCommissionCache()` export
- **`src/app/admin/management/commissions/page.tsx`** — Admin UI: per-service commission cards with %, fixed fee, enable/disable toggle, live calculation preview; saves to Firestore

### Default Commission Rates (overridable via admin panel)
| Service | Platform Commission | Partner Payout |
|---|---|---|
| Ride-Hailing | 25% | 75% (pilot) |
| Food Delivery Fee | 25% | 75% (agent) |
| Parcel Delivery | 25% | 75% (agent) |
| Handyman (FixHub) | 5% | 95% (technician) |
| Nanny (LyftCare) | 5% | 95% (caregiver) |
| Bus / Hotel | 0% (off) | 100% (partner) |

### Order Completion Commission Flow
1. `loadCommissionRates()` fetches live rates before each transaction
2. `calculateCommission(service, grossAmount, rate)` computes splits
3. Results are written to ride/order doc (`platformCommission`, `pilotPayout`/`agentPayout`, `commissionRate`)
4. Influencer promo splits (65/35) remain hardcoded per promo route

### Payment Protocol
- 3% protocol fee applied by MeSomb at payment initiation (separate from commission)
- `PAYMENT_SIMULATION=true` env var enables mock payments in development
- Webhook at `/api/webhook/mesomb` with idempotency guards

## Responsive System
A system-wide responsive framework was implemented across the entire platform:

- **`src/styles/responsive.ts`** — Canonical breakpoints (`xs:320`, `sm:480`, `md:768`, `lg:1024`, `xl:1280`, `xxl:1536`) and spacing scale
- **`src/hooks/useResponsive.ts`** — Enhanced responsive hook (`isMobile`, `isTablet`, `isDesktop`, `isLargeDesktop`, `isTouchDevice`, etc.)
- **`tailwind.config.ts`** — Custom screen scale matching breakpoints, including `xs` and updated `sm`
- **`src/app/globals.css`** — Fluid typography (`clamp()`), `.min-h-screen` → `100dvh` override, `.card-grid`, `.form-grid`, `.btn-responsive`, `.layout-responsive`, safe area utilities, touch target minimums, WebView compatibility, reduced-motion support
- **Role-based layouts** — All layouts updated to `min-h-dvh`; Agent layout upgraded to sidebar-on-desktop + bottom-nav-on-mobile (matching Driver layout pattern)

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS + shadcn/ui (Radix UI)
- **Database/Auth**: Firebase (Firestore + Firebase Auth + Firebase Admin SDK)
- **AI**: Google Genkit + Gemini
- **Storage**: AWS S3 (af-south-1 region)
- **Email**: Mailgun (multi-sender: verify/promotions/support/eatapay/noreply, {{variable}} substitution)
- **Payments**: MeSomb
- **SMS/WhatsApp**: Twilio
- **Maps**: Google Maps API
- **Package Manager**: npm

## Project Structure
- `src/app/` – Next.js App Router pages and layouts
- `src/components/` – Shared UI components
- `src/lib/` – Utility functions and Firebase config
- `src/context/` – React context providers
- `src/hooks/` – Custom React hooks
- `src/ai/` – Genkit AI flows
- `src/api/` – API utilities
- `src/emails/` – React Email templates

## Security Architecture

### Middleware (`middleware.ts`)
- Runs on every request via Next.js Edge Runtime
- Injects security headers: `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, `Permissions-Policy`
- Enforces strict CORS on all `/api/*` routes — only `eatalyft.cm`, `dev.eatalyft.cm`, and approved dev/preview domains are allowed
- Handles preflight (`OPTIONS`) requests automatically
- Redirects HTTP → HTTPS in production

### API Security Utilities (`src/lib/api-auth.ts`)
- `verifyToken(request)` — Firebase Admin SDK ID token verification; **all routes must use this** instead of inline `auth.verifyIdToken()`
- `requireAdmin(request)` — token verification + RBAC check (roles: `admin`, `superAdmin`, `super_admin`)
- `withAdminAuth(handler, requiredPermission?)` — HOF wrapping CORS + rate-limiting + JWT verification + permission check for API routes
- `resolveAdminContext(uid)` — resolves effective permissions by merging `roleId` role perms + direct perms
- `serverRateLimit(ip, route, max, windowMs)` — in-memory per-IP rate limiting
- `getClientIp(request)` — extracts real IP from `x-forwarded-for`
- `isSafeRedirectUrl(url)` — validates redirect targets against whitelist (prevents open redirect attacks)

### Auth Refactoring Rules (enforced across all API routes)
1. Auth (`verifyToken` / `requireAdmin`) is always the FIRST operation in every route handler — before DB checks, before `request.json()`
2. `userId` is always derived from `authResult.decoded.uid` — NEVER from the request body
3. DB unavailability returns 503 only after auth succeeds
4. Raw `(error as Error).message` is never returned in HTTP responses — only logged server-side; generic messages go to clients
5. All routes have `export const runtime = "nodejs"` (required for Firebase Admin SDK)
6. `getAuth()` is not imported individually in route files — `verifyToken()` handles it internally

### Secured Routes (auth refactored — complete)
All API routes now use canonical `verifyToken()` or `requireAdmin()`. No inline `auth.verifyIdToken()` calls remain in any route.

**verifyToken() routes** (any authenticated user):
- `rides/arrived`, `rides/start`, `rides/cancel`, `rides/complete`, `rides/accept`, `rides/request`, `rides/fetch`
- `location/update`, `drivers/nearby`, `jobs/nearby`
- `services/create`, `services/complete`, `services/vendor-ready`, `services/assign`
- `services/food/create`, `services/food/fetch`, `services/food/complete`, `services/food/vendor-ready`
- `services/parcel/create`, `services/parcel/complete`
- `s3/upload-url`, `s3/delete` — userId derived from token (never from body)
- `whatsapp/send`
- `payments/route` — rate-limited, Zod-validated (reference implementation)

**requireAdmin() routes** (admin role only):
- `admin/clear-email-logs`, `admin/flush`, `admin/clear-cache`, `admin/collect-cash`, `admin/refund`
- `email/campaign`, `email/compose`, `email/verify-sender`, `email/test-send`
- `services/admin-assign`, `services/food/admin-assign`, `services/parcel/admin-assign`

### RBAC System (`src/lib/permissions.ts`)
- 30+ granular permissions in 5 groups: `users`, `rides`, `food_orders`, `management`, `platform`
- Standard role templates: `viewer`, `support_agent`, `operations_manager`, `finance_admin`, `super_admin`
- Backward-compatible legacy section IDs for existing permission checks
- Permissions: `wildcard *` = full access; each section has `read`, `write`, `delete` sub-permissions

### Role Management
- Custom roles stored in Firestore `/roles` collection (readable by any admin, writable by super_admin only)
- System roles have `isSystem: true` and cannot be deleted
- Admin accounts can have a `roleId` field; effective permissions = union of role perms + direct perms
- Real-time permission sync via `onSnapshot` in `use-admin` hook
- Immutable audit log in Firestore `/audit_logs` — update/delete denied by security rules

### Intelligent Layout Monitoring System
- `src/lib/layout-engine.ts` — pure, SSR-safe core: `computeLayoutState(width, height, el)` returns `LayoutState` with breakpoint, overflow flags, scale, spacing, stacking, density, and pre-computed Tailwind class tokens
- `src/hooks/use-layout-monitor.ts` — ResizeObserver hooks:
  - `useLayoutMonitor(ref)` — watches a specific DOM element
  - `useViewportMonitor()` — watches full viewport (falls back to window resize)
  - `useContainerQuery(queries)` — component-level container queries (JS equivalent of CSS container queries)
  - `useAdaptiveValue(layout, map)` — breakpoint-mapped value resolver (like Chakra UI responsive syntax)
- `src/context/layout-monitor-context.tsx` — global `LayoutMonitorProvider` (wraps root layout):
  - `registerElement(id, el)` / `unregisterElement(id)` — register any DOM element for monitoring
  - `subscribeElement(id, cb)` — reactive subscription to element layout changes
  - `useViewport()` — shorthand hook for viewport state
  - `useElementLayout(id)` — reactive hook for a registered element's state
- `src/components/ui/adaptive-layout.tsx` — ready-to-use components:
  - `<AdaptiveLayout monitorId>` — container that registers itself globally and fires `onLayoutChange`
  - `<AdaptiveStack breakAt={640}>` — flex stack that flips vertical ↔ horizontal at a container width
  - `<AdaptiveGrid minColWidth={280} maxCols={4}>` — grid that auto-computes column count from real measured width
  - `<BreakingPointGuard threshold={60} fallback={…}>` — renders fallback when container is near a breakpoint or overflowing
  - `<AdaptiveText heading>` — text that scales its font-size class to the container
  - `<LayoutDebugOverlay>` — dev-only badge showing live breakpoint/width/overflow state (auto-hidden in production)
- Breaking point detection: `nearBreakpoint` flag fires when measured width is ±40px of any standard breakpoint — components can pre-emptively reflow before clipping occurs
- All hooks debounce via `requestAnimationFrame` (≈16ms) to prevent layout thrash

### Admin UI RBAC Features
- `/admin/management/roles` — create/edit/delete custom roles with permission checkboxes, template presets
- `/admin/management/admins` — manage admin accounts with "Edit Permissions" and "Assign Role" per account
- Admin layout sidebar items filtered by `hasPermission()` — users only see what they can access
- `AdminAuthGuard` redirects unauthenticated users to `/admin/login?redirect=<path>`
- 5 REST API routes under `/api/rbac/` for programmatic role management

### Server Logger (`src/lib/server-logger.ts`)
- Structured JSON logging to stdout/stderr (replaces console.log/warn/error in API routes)
- Levels: `info`, `warn`, `error`
- In production, `warn` and `error` entries are persisted to Firestore `admin_logs`
- Never exposes stack traces to clients — only generic user-facing messages returned from route handlers

### Protected Admin Routes
All `/api/admin/*` routes now require a valid Firebase ID token with an admin role:
- `POST /api/admin/flush` — cache flush (requires admin JWT)
- `POST /api/admin/clear-cache` — cache clear (requires admin JWT)
- `POST /api/admin/collect-cash` — cash settlement (requires admin JWT)
- `POST /api/admin/refund` — mission refund (requires admin JWT)
- `POST /api/admin/bootstrap` — super-admin provisioning (requires `ADMIN_BOOTSTRAP_SECRET` header; pre-auth since no admin exists yet)

### Rate Limiting
- Client-side: `src/lib/auth-rate-limiter.ts` — 3 attempts, 15-minute lockout (localStorage-based)
- Server-side: `src/lib/api-auth.ts serverRateLimit()` — in-memory per-IP (apply to `/api/auth/*` routes as needed)

### New Environment Variable
- `ADMIN_BOOTSTRAP_SECRET` — Secret required to call `POST /api/admin/bootstrap`; set in Replit secrets

## Proximity & Dispatch System (v2.0)

Real-time location-based proximity filtering implemented across all services:

### Rules
- Drivers/agents only receive jobs within **20km** (admin-configurable)
- Dispatch sees all jobs and partners within **30km** (admin-configurable)
- Radii are configured in Firestore at `system/settings/proximity/config`

### New API Endpoints
| Endpoint | Description |
|----------|-------------|
| `POST /api/location/update` | Update driver/agent GPS location (auth required, GPS validated) |
| `GET /api/jobs/nearby?lat=&lng=&radius=` | Fetch open jobs within radius for drivers/agents |
| `GET /api/drivers/nearby?lat=&lng=&radius=` | Fetch online drivers/agents (admin/dispatch only) |

### WebSocket Events (v3.0)
| Event | Direction | Description |
|-------|-----------|-------------|
| `register` | client→server | Authenticate, join role + user rooms |
| `location:update` | client→server | Driver/agent/handyman/nanny GPS update (1 s rate limit) |
| `location:broadcast` | server→clients | Location forwarded to admin/dispatch/trackers |
| `trip:join` / `trip:leave` | client→server | Join/leave bus trip update room (`trip_<id>`) |
| `order:track` / `order:untrack` | client→server | Join/leave food order tracking room (`order_<id>`) |
| `chat:join` / `chat:leave` | client→server | Join/leave real-time chat room (`chat:<id>`) |
| `chat:message` | bidirectional | Chat relay + recipient notification |
| `ride_request` | server→driver | Proximity-filtered ride request |
| `ride_accept/start/complete/cancelled` | server→user | Ride lifecycle events |
| `order_created/ready/picked_up/delivered` | server→vendor/user | Food order events |
| `parcel_pickup/delivered` / `new_delivery_request` | server→user/agent | Parcel events |
| `service_assigned` / `handyman_job_update` | server→handyman | Handyman events |
| `new_nanny_job` / `nanny_job_update` | server→nanny | Nanny events |
| `trip_update` | server→trip room | Bus trip status update |
| `notification` | server→user | Generic push notification |
| `system_update` | server→all | App version change / module toggle (triggers reload) |
| `admin_event` | server→admin | Partner online/offline + job lifecycle |
| `dispatch_event` | server→dispatch | Same as admin_event for dispatch room |
| `job:accepted` / `job:rejected` | client→server | Partner accepts/rejects a job |
| `job:assigned` | client→server | Dispatch assigns a job to a partner (admin/dispatch only) |
| `dispatch:nearby` | client→server | Query nearby online partners |
| `dispatch:nearby_result` | server→dispatch | List of nearby drivers/agents |
| `sendNotification` | client→server | Admin sends direct user notification |
| `sendRoleNotification` | client→server | Admin sends notification to a role room |
| `broadcastAll` | client→server | Admin sends global notification |

#### Internal HTTP Endpoints (x-ws-secret required)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/internal/emit` | POST | Emit any event — room, userId, proximity, or global |
| `/internal/nearby-drivers` | GET | Online partners near a coordinate |
| `/internal/stats` | GET | Live registry — connections, roles, locations |
| `/health` | GET | Public health check |

### Location Storage
- Firestore collection: `driver_locations/{userId}` — fields: `userId`, `role`, `latitude`, `longitude`, `isOnline`, `lastUpdatedAt`
- WebSocket in-memory registry: `locationRegistry` Map — used for instant proximity queries
- API falls back to Firestore if WebSocket engine is unreachable

### Admin Pages
- **Proximity Engine**: `/admin/settings/proximity` — configure driver radius, dispatch radius, job timeout, auto-assign rules
- **Dispatch Center**: `/admin/dispatch/dashboard` — real-time nearby partners and open jobs map dashboard

## Running the App
Two workflows run in parallel (both auto-start via the "Project" runner):

| Workflow | Command | Port |
|----------|---------|------|
| Start application | `npm run dev` | 5000 |
| WebSocket Engine | `npm run websocket` | 3001 |

```
npm run dev        # Next.js dev server on port 5000
npm run websocket  # Socket.IO WebSocket server on port 3001
npm run build      # production build
npm run start      # production server on port 5000
```

### Optional WebSocket env variable
- `NEXT_PUBLIC_WS_URL` — WebSocket server URL for the client (default: derived from app origin at port 3001)
- `WEBSOCKET_PORT` — Override server port (default: 3001)

## Required Environment Variables
Set these as secrets in Replit:

### Firebase (Client-side)
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FCM_VAPID_KEY`

### Firebase Admin (Server-side)
- `FIREBASE_PROJECT_ID` / `FB_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL` / `FB_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` / `FB_PRIVATE_KEY`

### AWS S3
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`
- `AWS_S3_BUCKET_NAME`

### Google
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
- `GEMINI_API_KEY`

### Mailgun
- `MAILGUN_API_KEY`
- `MAILGUN_DOMAIN`
- `MAILGUN_FROM_EMAIL`

### MeSomb Payments (via microservice)
- `MESOMB_MICROSERVICE_URL` — defaults to `https://mesomb.eatalyft.cm` if not set
- `MESOMB_WEBHOOK_SECRET` — optional signature verification for incoming webhooks

### Twilio
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`

## Replit-Specific Changes Made
1. Updated `dev` script: `next dev -p 5000 -H 0.0.0.0`
2. Updated `start` script: `next start -p 5000 -H 0.0.0.0`
3. Removed `--turbo` flag (compatibility)
4. Configured "Start application" workflow on port 5000

## Architecture Notes

### WebSocket System (`server/websocket.ts` + `src/context/socket-context.tsx`)

A Socket.IO server runs on **port 3001** alongside the Next.js app, providing real-time push for all roles.

**Key files:**
- `server/websocket.ts` — Standalone Socket.IO server (role rooms, location engine, event bus)
- `src/lib/socket.ts` — Client-side singleton that lazily connects to the WS server
- `src/context/socket-context.tsx` — React context: auto-connects on login, registers user by role, handles incoming notifications
- `src/hooks/use-socket.ts` — Re-export of `useSocket` for convenience

**Roles & rooms** (each user joins their role room + a personal `user:{uid}` room):
`admin` | `user` | `driver` | `agent` | `vendor` | `handyman` | `nanny` | `agency` | `dispatch`

**Key events:**
| Event | Direction | Purpose |
|-------|-----------|---------|
| `register` | client→server | Join role room after login |
| `locationUpdate` | client→server | GPS broadcast (drivers/agents) |
| `sendNotification` | client→server | Target specific user by UID |
| `sendRoleNotification` | admin→server | Broadcast to entire role room |
| `broadcastAll` | admin→server | Global broadcast to all users |
| `ride_request/accept/start/complete` | any→server | Ride lifecycle |
| `order_created/ready` | any→server | Food order lifecycle |
| `parcel_pickup/delivered` | any→server | Parcel lifecycle |
| `locationBroadcast` | server→client | Real-time GPS position update |
| `notification` | server→client | Push notification payload |
| `admin_event` | server→admin | System events for admin dashboard |

**Admin Broadcast Panel:** Available at `/admin/notifications` — select role target, compose message, send. Shows live connection status.



### Font Loading
Fonts are loaded via `next/font/google` (NOT raw `<link>` tags) in `src/app/layout.tsx`.
- `Plus_Jakarta_Sans` → CSS variable `--font-plus-jakarta` → Tailwind `font-display`
- `Noto_Sans` → CSS variable `--font-noto-sans` → Tailwind `font-body`
- Material Symbols icon font remains a raw `<link>` in `<head suppressHydrationWarning>`
- Switching away from raw `<link>` tags was required to eliminate React hydration errors caused by browser extensions injecting into `<head>`

### PWA Install Banner (`src/components/PWAInstallBanner.tsx`)
- **Always shows** when app is opened in a regular browser tab
- **Never shows** when already running as an installed PWA (`display-mode: standalone`)
- Dismiss is **session-only** (local React state, no localStorage/sessionStorage persistence)
- After app is uninstalled and browser is opened again, the banner reappears automatically
- iOS users see a step-by-step Share → Add to Home Screen guide

### Service Worker (`public/sw.js`)
- Cache version: `eatalyft-hub-v2` — bumped to force cache clear on existing installs

### Payment Architecture

Payment flow delegates to the external MeSomb microservice at `https://mesomb.eatalyft.cm`.

**Initiation flow:**
1. Client → `POST /api/payments` (creates `payment_requests` doc in Firestore)
2. → `POST /api/payments/initiate` (validates manifest, calculates 3% fee, records `transactions` doc)
3. → `POST https://mesomb.eatalyft.cm/api/payments/collect` (microservice calls MeSomb SDK)

**Webhook flow (Firestore updates):**
- MeSomb sends callback to webhook URL (configure in MeSomb dashboard)
- `POST /api/webhook/mesomb` handles all business logic:
  - Wallet top-ups (`credit` type)
  - Mission payment status updates (Ride/Parcel/Food/Bus/Handyman/Nanny)
  - Influencer promo payouts (65/35 split)
- `POST /api/mesomb/callback` — legacy alias that proxies to the same handler
- **Idempotency**: duplicate webhooks are ignored if status hasn't changed
- **Status conventions**: `payment_requests` uses UPPERCASE (`SUCCESS`/`FAILED`/`PROCESSING`); `transactions` uses lowercase (`success`/`failed`/`processing`)

**Configure MeSomb webhook URL** in the MeSomb dashboard to:
```
https://<your-production-domain>/api/webhook/mesomb
```

Key source files:
- `src/lib/payment.ts` — client-callable bridge function
- `src/app/api/payments/initiate/route.ts` — delegates to microservice
- `src/app/api/webhook/mesomb/route.ts` — comprehensive Firestore update handler

### PWA System (Splash, Install, Notifications)

**Splash Screen** (`src/components/SplashScreen.tsx`):
- Shows once per browser session on cold start (uses `sessionStorage` flag to avoid re-showing)
- Animated EataLyft logo: red glowing "E" badge + pulsing rings + brand name + progress bar
- Waits for Firebase auth to resolve before fading out (minimum 2 seconds display)
- Fades out smoothly in 600ms; z-index 99999 so it covers everything

**Install Banner** (`src/components/PWAInstallBanner.tsx` + `src/hooks/use-pwa-install.ts`):
- Bottom sliding banner for Android/Desktop (uses `beforeinstallprompt` event)
- iOS Safari step-by-step guide popup (Share → Add to Home Screen → Add)
- Install button in the public-facing header (`src/components/header.tsx`) — visible when installable or on iOS

**Install Success Animation** (inside `PWAInstallBanner`):
- Full-screen overlay with green checkmark animation triggered by `appinstalled` event
- Three pulsing rings + animated brand name + push-alert hint
- Auto-dismisses after 4.5 seconds

**App Update Notification** (inside `PWAInstallBanner`):
- Detects service worker updates via `updatefound` + `statechange` events
- Slide-down banner with "Reload Now" button — posts `SKIP_WAITING` to SW
- Shows in both browser AND standalone (installed) mode

**Background Push Notifications** (`public/firebase-messaging-sw.js`):
- Full deep-link routing for all mission types: rides, deliveries, food, handyman, nanny, chat
- `requireInteraction: true` for high-priority job requests
- Click-through navigation opens the correct in-app page

**Foreground Notifications** (`src/hooks/use-notifications.ts`):
- FCM `onMessage` listener shows actionable toast + plays notification sound
- Toast "Open" action button navigates to the relevant mission page

**VAPID Key Setup (required for push notifications):**
1. Firebase Console → Project Settings → Cloud Messaging tab
2. Under "Web Push certificates", generate or copy your VAPID key
3. Add it as an environment secret: `NEXT_PUBLIC_FCM_VAPID_KEY = <your_key>`
Without this key, FCM token registration is skipped and push notifications are disabled.

**iOS PWA meta tags** (in `src/app/layout.tsx`):
- `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style: black-translucent`
- `apple-touch-icon` links for home screen icon
- `mask-icon` for Safari pinned tabs

### Real-Time Chat System (WebSocket + FCM)

**Architecture:**
- `server/websocket.ts` — Socket.IO server on port 3001 handles `chat:join`, `chat:leave`, `chat:message`, `chat:typing` events
- Chat rooms named `chat:{chatId}` — both parties join on page load
- On send: writes to Firestore (persistence) + emits via WebSocket (instant delivery) + calls FCM (background push)
- Typing indicators: debounced 3-second timeout, emitted to peer via `chat:typing`

**`useMissionChat` hook** (`src/hooks/use-mission-chat.ts`):
- Auto-creates Firestore `chats` doc for any mission (ride | parcel | food | handyman | nanny)
- Queries by `rideId`/`parcelId`/`foodOrderId`/`handymanJobId`/`nannyJobId` to prevent duplicates
- Fetches both participant profiles from their respective collections
- Returns `chatId`, `isCreating`, `openChat()` — used across all provider mission pages

**Universal chat page** (`src/app/chat/[chatId]/page.tsx`):
- Joins WebSocket room on mount, leaves on unmount
- Instant message display via `chat:message` WS event (with notification sound)
- Animated typing indicator (three bouncing dots) appears when peer is typing
- Sends FCM background push via `sendChatNotification` for offline recipients

**Mission pages using `useMissionChat`:**
- `src/app/driver/ride/[rideId]/page.tsx` — ride chat
- `src/app/nanny/mission/[missionId]/page.tsx` — nanny job chat
- `src/app/agent/delivery/[deliveryId]/page.tsx` — parcel/food delivery chat

**Handyman mission page** (`src/app/handyman/mission/[jobId]/page.tsx`):
- New page: job details, client card, mission step protocol (Accepted → In Progress → Completed)
- Auto-creates chat session, chat button navigates to universal chat page
- Handyman dashboard "Next Up" card now links to `/handyman/mission/[jobId]`

### Ledger Hub — Accountant Terminal
Routes under `/ledger/` are for accountant-role users. Sidebar defined at `src/components/ledger/ledger-sidebar.tsx`.

| Route | Page | Description |
|-------|------|-------------|
| `/ledger/dashboard` | Accounting Dashboard | Live GMV, revenue, commission, service breakdowns |
| `/ledger/transactions` | Global Ledger | All transactions with filters, invoice view, CSV export |
| `/ledger/settlements` | Payout Authority | Approve/reject payout requests from partners |
| `/ledger/reports` | Audit Reports | PDF/CSV generation for accountants |
| `/ledger/partners` | Partner Wallets | All partner wallet balances (drivers, agents, nannies, handymen, vendors, agencies, hotels) |
| `/ledger/users` | Client Nodes | All user wallet balances with search, balance adjustment |

### Super Admin Bootstrap
The hardcoded super admin UID is `pIjFp8ajD0ZLIE4rCqucJQFMQwZ2` (email: `admin@eatalyft.cm`).
The `useAdmin` hook grants super admin access to that UID **without a Firestore check**.

To bootstrap the Firestore `admins` + `users` documents:
1. Set Firebase Admin SDK secrets: `FB_PROJECT_ID`, `FB_CLIENT_EMAIL`, `FB_PRIVATE_KEY`
2. Then call `POST /api/admin/bootstrap` (no auth required on that route)
3. Or click "Bootstrap Super Admin" on `/admin/management/admins` (requires Admin SDK too)

Without Firebase Admin SDK credentials set, Firestore document creation is unavailable from server actions.

### Health Monitoring System
Endpoints available for UptimeRobot polling (no auth required):

| Endpoint | What it checks | HTTP status |
|----------|---------------|-------------|
| `GET /api/health` | All services aggregated | 200 healthy / 207 degraded / 503 down |
| `GET /api/health/payments` | MeSomb payment API | 200 / 503 |
| `GET /api/health/dispatch` | Dispatch engine API | 200 / 503 |
| `GET /api/health/database` | Firebase Firestore | 200 / 503 |

Public status page: `/status` — auto-refreshes every 60 seconds, shows latency and service badges.

Core module: `src/lib/health-checker.ts`
- Each check has a 5-second timeout via `AbortController`
- Aggregation: 0 down = healthy, ≥60% down = down, otherwise degraded
- Console logs: `[MONITOR] <service> DOWN — <reason>`
- `/status` is exempt from the PermissionGate dialog and AppInitializer loading gate

### Responsiveness (`src/app/globals.css`) 
- Added utility classes: `.page-container`, `.text-fluid-*`, `.grid-auto-fit-*`, `.safe-top`, `.safe-bottom`
- All images/videos/iframes capped at `max-width: 100%`
- Touch targets enforced at `min-height: 44px` on small screens  

---

## Mobile Apps (`mobile/`)

Four production-ready Expo/React Native apps built for the Cameroonian market.

### Apps
- **Customer** (`mobile/customer/`) — Rides, Food, Parcels, Wallet, Notifications
- **Driver** (`mobile/driver/`) — Dashboard with ride requests, Trip History, Earnings, KYC registration
- **Vendor** (`mobile/vendor/`) — Orders, Menu CRUD, Analytics, Store management
- **Agent** (`mobile/agent/`) — User management, live operations monitor, approval queue, dispute resolution

### Shared Layer (`mobile/shared/`)
All four apps import from this shared layer:
- `api.ts` — All API calls to the Next.js backend
- `firebase.ts` — Firebase Auth + Firestore + RTDB
- `socket.ts` — Socket.IO client
- `store.ts` — Zustand stores (Auth, Ride, Cart, Order, Wallet, Notifications, Driver)
- `hooks.ts` — `useAuthListener`, `useRealtimeDoc`, `useRealtimeCollection`, `useSocket`, `useLocation`, `useLocationTracking`, `useNotifications`, `registerFcmToken`
- `theme.ts` — Colors (primary: #DC2626), Fonts, Spacing, BorderRadius
- `types.ts` — Full TypeScript types for all entities
- `utils.ts` — `formatCurrency`, `formatDate`, `estimateFare`, `getStatusColor`, `getInitials`, `timeAgo`

### Auth Guard Pattern
Each app enforces role-based access:
- Customer app → requires `role: 'user'`
- Driver app → requires `role: 'driver'`
- Vendor app → requires `role: 'vendor'`
- Agent app → requires `role: 'agent'` (auto-signs-out any other role)

### Tech Stack (Mobile)
- **Framework**: Expo SDK + Expo Router (file-based routing)
- **State**: Zustand
- **Backend**: Firebase (same project as web) + Socket.IO (port 3001)
- **Styling**: StyleSheet with theme tokens
- **Push**: Firebase Cloud Messaging (FCM)
- **Maps**: Google Maps API (Customer + Driver)

See `mobile/README.md` for full API reference and setup instructions.

---

## Recent Fixes (Apr 24, 2026)

### Mouse wheel scroll blocked in web mode
- **File**: `src/components/SplashScreen.tsx`
- **Cause**: Splash overlay used `pointerEvents: 'all'` while visible, trapping wheel/click events for ~4s on every page load.
- **Fix**: Splash is purely decorative — set `pointerEvents: 'none'` permanently so the page underneath stays interactive even while the splash is on screen.

### Per-trip base fare set by managers/sub-agents not reflecting
- **File**: `src/lib/bus/pricing.ts` → `calculateBusBreakdown`
- **Cause**: Route overrides (`system/settings/bus/config.routeOverrides`) were prioritized **above** the trip's own `price`, so any global route override silently replaced the per-trip fare an agency manager / station sub-agent had set.
- **Fix**: Resolution order is now `trip.price (>0) → route override → config default`. Manager-set fares always win.

### Bus booking fee not reflected on checkout (wallet + Mobile Money)
- **File**: `src/app/trips/[tripId]/page.tsx` (this is the actual bus checkout page; `/checkout` is not used for bus)
- **Cause**: The order summary only showed `seats × price`, but `/api/bus/book-trip` charges an additional `500 XAF/seat` platform fee server-side. The wallet balance check and the displayed total both omitted the fee, so users were charged more than they saw.
- **Fix**: Added `BOOKING_FEE_PER_SEAT = 500` constant. Order summary now shows Subtotal + Booking Fee + Total. `totalFare` includes the fee, so wallet sufficiency check and Mobile Money handoff both reflect the actual amount that will be deducted.
