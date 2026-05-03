# EataLyft Technologies – Next.js Super App 

## Overview
EataLyft Technologies is a multi-service platform, encompassing food delivery, ride-hailing, hotel bookings, parcel delivery, and bus travel. Built with Next.js 15, Firebase, and Google Genkit AI, the project aims to provide a comprehensive super app experience. The platform includes sophisticated features like a multi-level bus commission and agency management system, native mobile hotel booking experiences, unified service history, real-time location tracking, and an advanced messaging system. Business vision includes expanding service offerings and refining user and partner experiences across all verticals.

## User Preferences
I want iterative development. Ask before making major changes.

## System Architecture

### UI/UX Decisions
- **Responsive Design**: A system-wide responsive framework is implemented using Tailwind CSS, custom breakpoints, and a `useResponsive` hook. Fluid typography, adaptive layouts, safe area utilities for mobile, and touch target minimums ensure a consistent experience across devices.
- **Branding**: Utilizes brand assets like `eatalyft-car.png` and `eatalyft-bot.png` in animated components (`<EatalyftBot>`, `<EatalyftCarLoader>`) to enhance user engagement and brand recognition.
- **Apple-Safe Headers**: Mobile app headers (e.g., in Ride onboarding, Food, Parcel) are designed to be "Apple-safe" using `pt-safe` to accommodate iOS notches and dynamic islands.
- **PWA Features**: Includes splash screens, an install banner for seamless PWA adoption (with iOS-specific guides), and app update notifications.
- **Operator Panel Theme System (May 2026)**: ALL operator panel pages (agent, driver, vendor, handyman, nanny, dispatch) have been upgraded with a premium red (#f20d0d) UI and explicit dark/light theme support. Design system: Dark `bg-[#070707]`, cards `bg-[#0f0f0f] border-white/[0.07]`; Light `bg-[#f2f2f2]`, cards `bg-white border-slate-200`. Theme toggle: local `isDark` state via `localStorage.getItem('theme') || 'dark'` + `document.documentElement.classList`. Every outer wrapper now uses explicit Tailwind colors — never `bg-background` — to avoid the global CSS variable `--background` (#221010 reddish) bleeding through. Inner frosted-glass headers use `bg-background/80 backdrop-blur-xl` (fine at reduced opacity). Layouts (agent, driver, dispatch), mission pages, portfolio pages, ride completion pages, pending pages, delivery pages, driver map, vendor payouts/reports, and all other operator sub-pages are covered.

### Critical Environment Notes
- **SWC Binary Fix (Apr 2026)**: The `@next/swc-linux-x64-gnu` and `swc-linux-x64-musl` native binaries were corrupted during a failed `npm install` (ENOTEMPTY error). This caused Next.js to crash with a Bus error (SIGBUS) immediately after printing "✓ Starting...". Fix: downloaded fresh binaries from the Next.js CDN via `.cache/next-swc/` and replaced them in `node_modules/@next/swc-linux-x64-*/`. If this happens again, delete the `.node` files and restart — Next.js will auto-download fresh ones.
- **Custom Dev Server**: `server/dev-server.js` — uses the Next.js programmatic API (`next({ dev: true })`) instead of the CLI's IPC parent-child architecture. More stable in the Replit environment. `npm run dev` points to this script.

### Technical Implementations
- **Next.js 15 App Router**: The core framework for the web application, leveraging server components and modern Next.js features.
- **Firebase**: Used for real-time database (Firestore), authentication (Firebase Auth), and server-side operations (Firebase Admin SDK).
- **Google Genkit AI**: Integrated for AI capabilities, particularly in the chat system for FCM push notifications.
- **WebSocket Engine (Socket.IO)**: A standalone Socket.IO server running on port 3001 provides real-time communication for chat, location updates, and mission lifecycle events across all roles.
- **Transactional Email System**: Event-driven email triggers for various platform actions (e.g., ride booked, ticket booked) using Mailgun and branded, mobile-responsive templates with embedded QR codes.
- **Financial & Commission System**: A centralized commission engine with admin-configurable rates stored in Firestore, supporting multi-level pricing and partner yield calculations.
- **Proximity & Dispatch System**: Real-time location-based filtering for job assignments (drivers/agents) and monitoring (dispatch), with configurable radii.
- **Security Architecture**: Robust middleware for security headers, strict CORS, API authentication (`verifyToken`, `requireAdmin`), RBAC (Role-Based Access Control) with granular permissions, centralized logout, and multi-tab session synchronization.
- **Messaging System**: A production-grade WhatsApp-like messaging system with real-time delivery via WebSockets, Firestore persistence, FCM push notifications, and online presence tracking.
- **Full Multimedia Chat System (May 2026)**: Voice notes (MediaRecorder → 60s limit → S3 upload → waveform player with scrub bar), location sharing (Geolocation API → Google Maps Static API preview card, OpenStreetMap fallback), extended Firestore message schema (`type: "text"|"voice"|"location"`, `voice_url`, `location:{lat,lng}`, `status:"sent"|"delivered"|"read"`, `messageId`), UUID deduplication (Set tracks all message IDs; WS relay never shows a message twice), IndexedDB offline queue (`useChatOfflineQueue` hook — auto-flushes on reconnect), WebSocket server extended to relay voice/location types with per-type notification body, FCM `sendChatNotification` maps `__voice__` → "🎵 Sent a voice message" and `__location__` → "📍 Shared their location", `chat` folder added to S3 upload allow-list. New files: `src/hooks/use-voice-recorder.ts`, `src/hooks/use-chat-offline-queue.ts`, `src/components/chat/voice-message.tsx`, `src/components/chat/location-message.tsx`.
- **Secure Communication System (May 2026)**: Full per-booking communication workflow across all services (ride, parcel, food, handyman, nanny). Key additions: `GET /api/chat/phone` — server-side only phone lookup (verifies participant membership + booking active status before returning `tel:` number; phone never exposed client-side); booking status gate in `/chat/[chatId]` — input/call button/quick replies disabled when booking is `completed` or `cancelled`, with a "Chat closed" banner; wired Phone button uses carrier dialer (`window.location.href = tel:...`); driver chats inbox at `/driver/chats`; agent chats inbox at `/agent/chats`; "Comms" nav item added to both driver and agent panel layouts; Firestore composite indexes added for `messages` (senderId+timestamp, senderId+read+timestamp) and `chats` (participants+updatedAt, rideId/parcelId/foodOrderId/handymanJobId/nannyJobId + createdAt).
- **Mobile Applications**: Four production-ready Expo/React Native apps (Customer, Driver, Vendor, Agent) sharing a common codebase for APIs, Firebase, Socket.IO, Zustand stores, hooks, and theming.

### Feature Specifications
- **Bus Commission & Agency Management**: A six-module system replacing legacy hardcoded fees with a fully configurable, multi-level pricing engine. Includes admin consoles for pricing, revenue analytics, and sub-agent management. Supports per-seat and per-booking breakdowns, route overrides, and peak multipliers.
- **Native Mobile Hotels**: Full native customer hotel discovery, detail, and booking screens. Includes category filtering, top towns carousel, nearby listings, real-time room selection, and integration with unified history. Hotel owner profiles gained operational settings.
- **Unified History**: A single timeline merging all service bookings (rides, food, parcels, bus, hotels) with filtering, sorting, and deep-linking capabilities.
- **Background Location**: Mobile tasks for streaming driver/agent GPS to Socket.IO and RTDB, even when the app is backgrounded.
- **Payout Requests**: A system for drivers and agents to request payouts from their earnings, managed by the web admin.
- **Ticket Registry & Management**: Comprehensive CRUD operations for bus tickets, including seat conflict validation, atomic updates, and an immutable audit log for every change. Global manager views and station-level booking management are provided.
- **Travel Agency Manager Portal**: Dedicated portals for `agency_manager` and `sub_agent` roles with specific dashboards, trip management, sub-account management, fleet registry, wallet, and analytics.
- **Admin Control Center**: New admin pages for managing environment variables, integrations, system jobs, and health checks.
- **WAHA WhatsApp Gateway**: Self-hosted WhatsApp notification microservice integration. Includes `src/lib/waha.ts` (gateway client), `src/lib/notifications.ts` (unified dispatcher with NotificationEvent enum wired into all service flows), 6 admin API routes under `/api/admin/waha/*` (status, restart, qr, check, logs, resend), and `/admin/whatsapp` admin management page with real-time Socket.IO `waha:status` events. New routes: `/api/wallet/credit`, `/api/wallet/debit`, `/api/auth/otp`. Wallet and OTP operations fire WhatsApp + FCM notifications.
- **Intelligent Layout Monitoring System**: A core module and set of React hooks for monitoring and reacting to layout changes, enabling adaptive UI components.
- **Live In-App Tracking (Apr 2026)**: Both ride (`/ride/[rideId]`) and parcel (`/parcel/[parcelId]`, `/track/[parcelId]`) tracking screens render through a single shared `<LiveRouteMap />` component. The map decodes the stored `routePolyline` instantly via `google.maps.geometry.encoding.decodePath` (no Directions round-trip), then falls back to the Directions service if absent. A new `useLivePartnerLocation(partnerId)` hook subscribes to the WebSocket Engine `tracking:{partnerId}` room (via `trackUser`/`untrackUser`) and listens for `location:broadcast` events; it returns `{position, trail, isLive, ageMs}` and degrades gracefully to the Firestore `drivers/{id}.location` or `agents/{id}.currentLocation` snapshot when the socket is unavailable. The booking pages capture route metadata (`routeDistanceMeters`, `routeDurationSeconds`, `routePolyline`) at submit time — parcels through `/api/services/parcel/create`, rides through `/api/rides/request` (also persisting `distanceKm`, `etaMinutes`, `promoId/Code/discount`). Firestore rules type-check these new fields on create for both `parcels` and `rides`; new composite index `rides(userId, status, createdAt desc)` powers the live active-ride card. A green animated "Live" pill appears on the map whenever socket-driven GPS is fresh.
- **Live Parcel Routing (Apr 2026)**: The parcel page (`/parcel`) now calls the Google Directions API (debounced, cancellable) whenever both Collection Node and Delivery Terminal are set. Real driving distance + duration drive a live `Estimated Total` breakdown (tier baseFare + per-km × distance × speed multiplier − promo) and the on-screen ETA. Route metadata (`routeDistanceMeters`, `routeDurationSeconds`, `routePolyline`, `distanceFareXAF`, `baseFareXAF`) is persisted on parcel creation through `useBooking` → `/api/services/parcel/create`. Firestore rules type-check these new fields on create; new composite indexes on `parcels(userId, status, createdAt desc)` and `parcels(userId, status, updatedAt desc)` power the live active-parcel card. The Apple-safe header was added to `/parcel`, the typing bug in `PlaceAutocompleteInput` was fixed (focus-aware sync), `/profile/addresses` gained tap-to-edit (re-search or drag-pin) on each saved address, and `ProfileSubHeader` now uses `max(env(safe-area-inset-top), 0.5rem)` for guaranteed iOS notch clearance.
- **Redis Caching Layer (Apr 2026)**: A complete production-grade Redis layer at `src/lib/redis/` covering 10 verticals. Built around four foundation modules (`keys.ts` namespace builder, `client.ts` lazy TLS-aware singletons with sub/pub clients, `flags.ts` per-feature kill switches, `helpers.ts` `withCache`/`withLock`/`atomicIncrement`/`safeGet`-`SetJSON`/`mGet`/`pipeline`); shared infrastructure (`session.ts`, `rateLimiter.ts` powered by `rate-limiter-flexible`, `geoIndex.ts` GEOADD/GEOSEARCH wrapper, `pubsub.ts` channels for `presence`/`location`/`dispatch`/`notifications`/`events`); and a per-vertical service file under `services/` for rides, logistics, food, grocery (incl. pharmacy), bus, hotel, flights, homeservices, nanny, and rentals — each with its own TTL matrix and domain types. BullMQ queues (`queues.ts`) cover `dispatch:{vertical}:{zoneId}`, `notifications`, `settlements`, `surge`, `analytics`, and `flights:holdexpiry` with retry policies. `invalidation.ts` runs an event-driven listener on every `events:{vertical}` channel plus pattern-based + nuclear delete helpers. `monitoring.ts` exposes `getCacheStats`, `getQueueHealth`, `getSlowLogs`, and `runHealthCheck`. Barrel: `import { redis } from "@/lib/redis"`. Feature flags default OFF for every vertical and queue (only `sessions` + `rateLimiting` ON), so importing the layer is a no-op until each vertical is wired in. Configured via `REDIS_URL` (Redis Cloud, af-south-1, TLS auto-detected from `rediss://`) and `REDIS_KEY_PREFIX` (`eatalyft:dev:` / `eatalyft:prod:`). Scripts: `npm run redis:ping` (latency + version), `npm run redis:init` (verify + pre-warm static data + flag matrix), `npm run redis:warmup` (bus schedules / restaurants / hotels / surge), `npm run redis:validate -- --all` (cache hit/miss + concurrency + invalidation per vertical). `client.ts` sanitises pasted `REDIS_URL` strings (strips a leading `redis-cli -u` if present). All modules degrade silently to passthrough when Redis is unreachable, so the app continues to function.
- **Profile (mobile-first)**: `/profile` shows a dark identity card, 4-stat row (rides/orders/parcels/rating), EataPay wallet (with hide/show + Add Money/Send/Transactions actions), Account list (Personal Info, Security, Payment Methods, Saved Addresses, Notifications, Privacy), Preferences list (Default Ride Type, Food Preferences, Language, Theme, Accessibility), EataLyft Premium card, Activity Summary with month-over-month % delta, and Logout. Sub-routes: `/profile/addresses` (CRUD via `users/{uid}/addresses` subcollection), `/profile/payment-methods` (CRUD via `users/{uid}/payment_methods` subcollection — only `last4`+`brand` for cards), `/profile/notifications`, `/profile/privacy`, `/profile/security` (password reset, 2FA toggle, biometric toggle, sign-out everywhere), `/profile/preferences` (default ride type, food tags, accessibility). All preferences persist to `users/{uid}.preferences.{notifications,privacy,security,defaultRideType,foodPreferences,accessibility,theme}` and are visible/editable from the admin user editor. Firestore rules grant the owner read+write on `addresses` and `payment_methods` subcollections; admin retains full access.

- **Centralized Auth + Routing (May 2026)**: All 6 identified auth/routing gaps closed. (1) `middleware.ts` now uses `getLoginPathForSubdomain(subdomain)` from `src/lib/subdomains.ts` — unauthenticated visitors to `admin.eatalyft.cm` land on `/admin/login`, not `/login`. (2) `src/lib/subdomains.ts` updated: `SubdomainConfig` has a `loginPath` field + `getLoginPathForSubdomain()` helper. (3) `src/app/login/page.tsx` `redirectByRole()` now checks `getRedirectAfterLogin()` (reads `?next=` param then `localStorage.redirect_after_login`) BEFORE the role switch — deep links are honored after login. (4) `src/components/AppInitializer.tsx` PwaRedirect replaced duplicated switch with `getDashboardForRole(role)`; RoleGuard now redirects to `getLoginPathForRoute(pathname)?next=pathname` instead of `/`. (5) NEW `src/lib/auth-redirect.ts` — `isSafeNextPath`, `buildLoginRedirect`, `getRedirectAfterLogin`, `clearRedirectAfterLogin`, `saveRedirectAfterLogin` — centralized open-redirect prevention and deep-link helpers. (6) NEW `src/hooks/use-require-auth.ts` — `useRequireAuth()` hook with role-aware login path and `?next=` preservation. (7) 16 scattered pages (`food`, `ride`, `profile/*`, `services`, `scan`, `parcel/history`, `hotels`, `food/[restaurantId]`, `dashboard`, `wallet/send`) updated: `usePathname` imported, `router.push('/login')` replaced with `router.replace('/login?next=' + encodeURIComponent(pathname))`. Driver profile logout fixed to `/driver/login`. Agency sidebar logout fixed to `/signup/agency/login` (no ?next= — intentional logout).

- **PWA Auth & Role-Based Routing System (May 2026)**: Production-grade auth entry system wired end-to-end. `src/middleware.ts` (NEW — edge runtime) runs on every request: verifies `__eatalyft_session` cookie on all protected paths, redirects expired cookies to `/session-expired`, redirects absent cookies to the role-specific login page, rewrites subdomain requests to internal panels in production, and sets `Cache-Control: no-store` on all protected routes. `src/lib/role-routes.ts` (NEW) is the single source of truth for all role→dashboard and role→login mappings covering every role in the system (user, driver, agent, admin, superAdmin, vendor, creator, influencer, accountant, dispatch, dispatcher, agency, agency_manager, sub_agent, hotel, handyman, nanny, station, support). `src/app/app-entry/page.tsx` (NEW) is the PWA manifest `start_url` — shows a fullscreen "Launching EataLyft…" loading screen, resolves Firebase auth state + Firestore role, then redirects to `ROLE_DASHBOARD_MAP[role]`, or `/login` if unauthenticated. `public/manifest.json` `start_url` updated from `/?source=pwa` to `/app-entry?source=pwa`. `src/app/session-expired/page.tsx` (NEW) — shows "Session expired. Redirecting to login…" with a 2-second animated countdown progress bar, then redirects to the role-appropriate login page (passed via `?login=` param). `src/app/unauthorized/page.tsx` (UPGRADED to client component) — premium 403 screen with "Go to My Dashboard" button that resolves the user's actual dashboard from Firestore. `src/lib/api-client.ts` upgraded: permanent 401 after token refresh calls `handlePermanent401()` which redirects to `/session-expired` with correct login path for the current panel. `src/lib/subdomains.ts` updated: `creators` SUBDOMAIN_MAP entry now includes both `creator` and `influencer` roles. Middleware degrades gracefully: if `SESSION_JWT_SECRET` is not configured, it passes all requests through without blocking (page-level guards handle auth).

- **Multi-Panel Architecture (May 2026)**: Full platform-grade multi-tenant setup. Each subdomain maps to a Next.js route panel: `agency.eatalyft.cm→/agency`, `vendor.eatalyft.cm→/vendor`, `admin.eatalyft.cm→/admin`, `creators.eatalyft.cm→/creators`, `ledger.eatalyft.cm→/ledger`, `dispatch.eatalyft.cm→/dispatch`. Routing is handled in `src/lib/subdomains.ts` (SUBDOMAIN_MAP + helpers). Middleware (`middleware.ts`) extracts subdomain from host, verifies session JWT, enforces role RBAC, and rewrites paths. New components added: `src/components/agency/agency-sidebar.tsx` (dark-themed 12-item nav), `src/components/creators/portal-sidebar.tsx` (collapsible dark sidebar with fuchsia/pink accent), `src/components/creators/portal-mobile-nav.tsx` (floating bottom nav for mobile). New panel: `/creators` (layout + login + dashboard + 7 sub-routes). Panel landing pages at `/vendor`, `/agency`, `/dispatch`, `/ledger`, `/creators` (all premium dark glassmorphism UI). Post-login `redirectByRole` in `src/app/login/page.tsx` now uses `window.location.href` for subdomain redirects in production (reads `NEXT_PUBLIC_APEX_DOMAIN`) and falls back to relative paths in dev. Agency layout updated to include AgencySidebar and proper unauthorized redirect.

- **Creators Hub Dashboard Rebuild (May 2026)**: Full redesign of `/creators/dashboard` matching the production screenshot. Design system switched from fuchsia/pink → **EataLyft red (#f20d0d)** across the entire portal. Key features: (1) **Theme toggle** — dark (`#070707` bg) / light (`#f2f2f2` bg) with preference persisted in localStorage; controlled via `CreatorThemeProvider` context (`src/components/creators/theme-context.tsx`) wrapping the entire creators layout; toggle available in header (mobile) and sidebar (desktop). (2) **Hero Earnings card** — total FCFA balance + weekly growth % + mini recharts sparkline. (3) **Promo code card** — copy-to-clipboard + WhatsApp share. (4) **Share message card** — pre-filled referral message with native share API + WhatsApp fallback. (5) **4-stat row** — Clicks, Signups, Invites, Conversion with growth indicators (reads `creator_stats/{uid}`). (6) **Earnings Overview** — recharts AreaChart with red gradient fill, week/month toggle. (7) **Leaderboard** — top 5 from `creator_leaderboard` with gold/silver/bronze crown badges; highlights rank #3 in red. (8) **Reward Milestones** — horizontal progress track (10/50/100/500 invites) with ✓/🎁/🔒 icons; reads global `creator_milestones` + per-user `creator_progress/{uid}`; built-in defaults so page renders with no Firestore data. (9) **Next Reward card** — target amount, invite progress bar. (10) **Referral Bonuses** — Per Signup 500 FCFA, Per Booking 1,000 FCFA, Cashout Bonus 5%. (11) **Recent Payout** — latest doc from `creator_payouts/{uid}/history` with paid/pending badge. (12) **Top Creator** — testimonial social proof card. (13) **Total Creators** — community count with avatar stack. Mobile nav updated to: Dashboard | Referrals | + (center) | Earnings | Profile. Sidebar updated: added Referrals + Rewards links, theme toggle + collapse buttons. New page: `/creators/referrals` (copy link, multi-channel share, tabs for My Referrals / Leaderboard). New Firestore collections: `creator_stats`, `creator_leaderboard`, `creator_milestones`, `creator_progress`, `creator_payouts/{uid}/history`, `creator_requests/{uid}/list`, `creator_reward_catalog`, `creator_referrals/{uid}/list`. Security rules + indexes added to `firestore.rules` and `firestore.indexes.json`.

## Replit Migration Notes (May 2026)

### Migration Summary
- All npm dependencies installed cleanly via `npm install` after clearing a corrupted `node_modules/`
- Two workflows configured and running:
  - **Start application**: `node server/dev-server.js` on port 5000
  - **WebSocket Engine**: `node server/websocket.js` on port 3001
- `SESSION_JWT_SECRET` auto-generated (48-byte hex) and stored as a Replit secret
- `FIREBASE_SERVICE_ACCOUNT_KEY` must be added to Secrets for server-side Firebase Admin operations (session cookies, role verification). Without it, the app works in read-only/public mode.

### Middleware Login Fix (May 2026)
Critical bug fixed: when `SESSION_JWT_SECRET` is configured, the middleware was enforcing RBAC on ALL subdomain paths including login pages, causing infinite redirect loops.

**Root cause**: `isSessionConfigured()` returned `true` → every unauthenticated visitor to `admin.eatalyft.cm/admin/login` was redirected back to `/admin/login` forever.

**Fix applied**:
- `src/lib/subdomains.ts`: Added `authPaths` field to each `SubdomainConfig` listing all login/signup paths per panel. Added `isAuthPageForSubdomain(subdomain, pathname)` helper and `sanitizeNextParam()` open-redirect-safe validator.
- `middleware.ts`: Auth check now skips when `isAuthPageForSubdomain(subdomain, pathname)` is `true`. `buildLoginRedirect()` helper adds `?next=<currentPath>` to login redirects. Security headers applied to all redirects.
- Login pages updated to use `useSearchParams()` + `getSafeRedirect()` inline helper:
  - `src/app/admin/login/page.tsx`
  - `src/app/vendor/login/page.tsx`
  - `src/app/signup/agency/login/page.tsx`
  - `src/app/login/dispatch/page.tsx`
  - `src/app/ledger/account/login/page.tsx`

**Affected panels**: admin, vendor, agency, dispatch, ledger, creators.
**Security**: `?next=` only accepts relative paths starting with `/` (not `//`) or same-domain absolute URLs — prevents open-redirect attacks.

## External Dependencies
- **Firebase**: Firestore, Firebase Auth, Firebase Admin SDK
- **Google Genkit AI**: Gemini
- **AWS S3**: For file storage (region `af-south-1`)
- **Mailgun**: For transactional email services
- **MeSomb**: Payment gateway
- **WAHA (WhatsApp HTTP API)**: Self-hosted WhatsApp gateway (primary), with Twilio as fallback
- **Twilio**: For SMS and WhatsApp notifications (fallback)
- **Google Maps API**: For mapping and location services
- **Socket.IO**: For real-time communication
- **Zustand**: State management for web and mobile
- **React Native**: Mobile application framework
- **Expo SDK**: Mobile application development tools
- **shadcn/ui (Radix UI)**: UI component library
- **qrcode / react-native-qrcode-svg**: QR code generation
- **html2canvas**: For capturing HTML elements as images

## Jarvis AI Bridge — Phase 1 (alongside WAHA, no breakage)

The Eatalyft super-app exposes a small surface for the external **Jarvis** Python service (FastAPI + Ollama + Whisper, runs in its own container) to drive WhatsApp conversations and trigger real actions. Phase 1 ships the security envelope and endpoint stubs only — WAHA stays in place until the Meta path is proven.

### What's live
- `src/lib/meta-whatsapp.ts` — outbound Meta Cloud API client (`sendText`, `sendAudio`, `sendMetaTemplate`, `sendLocalisedNotification`). Hits `POST https://graph.facebook.com/v19.0/{PHONE_NUMBER_ID}/messages`. Re-uses the localised French template builder from `src/lib/waha.ts`.
- `src/lib/meta-webhook.ts` — `verifyMetaSubscription` (GET handshake) + `verifyMetaSignature` (HMAC-SHA256 against `X-Hub-Signature-256`). Strict in production, soft-pass in dev (toggle via `SIGNATURE_VALIDATION`).
- `src/lib/jarvis-rate-limit.ts` — per-phone sliding-window limiter on Redis, `RATE_LIMIT_PER_USER` msgs/minute (default 30). Fails open if Redis is offline.
- `src/lib/jarvis-auth.ts` — `requireJarvisKey(req)` Bearer-token guard validating `EATALYFT_API_KEY`. Returns 503 if the key is unconfigured, 401 if missing/invalid.

### `/api/v1/*` Jarvis contract surface (matches `attached_assets/api_contracts.md`)

The Jarvis Python service (FastAPI bridge + OpenJarvis core) calls these. Set `EATALYFT_API_URL=https://eatalyft.cm/api` on the Jarvis side so its `/v1/...` paths resolve here.

**Lookup (real, wired to Firestore):**
- `GET  /api/v1/auth/phone/{phone}`         — phone → `{ user_id, firebase_uid, role, displayName, hasWallet }`
- `GET  /api/v1/wallet/balance?user_id=…`   — reads `wallets/{userId}.balance` (XAF)
- `GET  /api/v1/admin/anomalies?severity=…` — reads `system/settings/incidents`, filters out resolved

**Wired Phase 2 actions (forward to existing `/api/*` routes via `ADMIN_SECRET` + `X-On-Behalf-Of-Uid`):**
- `POST /api/v1/rides/request`   → `/api/rides/request`            (full pilot-matching pipeline)
- `POST /api/v1/orders`          → `/api/services/food/create`     (full vendor + email + notify pipeline)
- `POST /api/v1/parcels/send`    → `/api/services/parcel/create`   (full agent-assign + tracking pipeline)
- `GET  /api/v1/admin/health`    → `/api/health`                   (reshaped for Jarvis envelope)

**Remaining Phase-1 stubs (501, contract-shape envelope):**
- Rides:    `GET /api/v1/rides/{id}/status` · `POST /api/v1/rides/{id}/cancel`
- Food:     `GET /api/v1/restaurants` · `GET /api/v1/restaurants/{id}/menu` · `GET /api/v1/orders/{id}/track` · `POST /api/v1/orders/{id}/cancel`
- Parcels:  `GET /api/v1/parcels/{id}/track` · `GET /api/v1/parcels/{id}/eta`
- Wallet:   `POST /api/v1/wallet/pay` · `GET /api/v1/wallet/transactions`
- Admin:    `GET /api/v1/admin/reports/daily` · `GET /api/v1/admin/metrics` · `GET /api/v1/admin/drivers/active` · `POST /api/v1/admin/refund`

All routes:
- Require `Authorization: Bearer <JARVIS_SERVICE_KEY>` (server reads `JARVIS_SERVICE_KEY` *or* `EATALYFT_API_KEY` — same shared secret, two names allowed for cross-team convenience).
- Read context from `X-User-Id`, `X-User-Role`, `X-Service: jarvis` headers (set by the Bridge after the phone-lookup hop).
- POST endpoints consume one point from the per-user sliding-window rate limit (`RATE_LIMIT_PER_USER`/min, default 30; returns 429 + `retryAfter` seconds).
- Admin-flagged endpoints additionally require `X-User-Role: admin`.

### Server-to-server bypass: `ADMIN_SECRET` + `X-On-Behalf-Of-Uid`
- `src/lib/api-auth.ts` (`tryAdminBypass` + `withAuth` admin-bypass branch) accepts the `ADMIN_SECRET` env value as a Bearer token. When `X-On-Behalf-Of-Uid` is also present, the request executes as that user (with optional `X-On-Behalf-Of-Role`). This is how `/api/v1/*` forwarders propagate Jarvis-resolved Eatalyft user identities into Firebase-auth routes without minting custom tokens.
- `src/lib/internal-fetch.ts` (`callInternal`) is the canonical helper used by every wired v1 route — base URL falls back to `INTERNAL_API_URL` → `NEXT_PUBLIC_APP_URL` → request host.

### Inbound Meta WhatsApp webhook + voice
- `GET  /api/whatsapp/meta-webhook` — Meta `hub.challenge` handshake (uses `WEBHOOK_VERIFY_TOKEN`).
- `POST /api/whatsapp/meta-webhook` — HMAC-SHA256 verified (`META_APP_SECRET`); normalises `text`, `audio`/`voice`, `image`, `interactive`; for audio it resolves the short-lived Graph media URL using `WHATSAPP_TOKEN` and forwards `{message_id, from, type, text|audio:{media_id, media_url}}` to `${JARVIS_BRIDGE_URL}/process_message` with the shared bearer key. The Bridge runs Whisper on the audio and continues with normal intent extraction. Eatalyft never persists audio bytes. The webhook returns 200 immediately; bridge forward is fire-and-forget so we never trip Meta's webhook timeout.

### Phase-1 transitional `/api/ai/*` stubs (kept for safety, do not target from Jarvis)
The earlier `POST /api/ai/{book-ride,order-food,send-parcel}` and `GET /api/ai/{user-profile,order-status}` stubs are still mounted but superseded by the v1 surface above. Remove them once the Jarvis container is confirmed pointing at `/api/v1/*`.

### Required secrets (request via env-secrets)
- `EATALYFT_API_KEY` *or* `JARVIS_SERVICE_KEY` — shared bearer key for `/api/v1/*` and `/api/ai/*`
- `ADMIN_SECRET` — server-to-server bypass, required for v1 → internal forwarding
- `WHATSAPP_TOKEN` — Meta long-lived system-user token (also used to resolve audio media URLs)
- `PHONE_NUMBER_ID` — Meta phone-number ID
- `META_APP_SECRET` — used to verify `X-Hub-Signature-256` on incoming webhooks
- `WEBHOOK_VERIFY_TOKEN` — Meta GET-handshake verification token
- `JARVIS_BRIDGE_URL` — public URL of the Jarvis Python Bridge container (e.g. `https://jarvis.eatalyft.cm`)
- `WABA_ID` — WhatsApp Business Account ID (for template management)
- `ADMIN_PHONE` — phone allowed to use admin-mode commands
- (optional env) `RATE_LIMIT_PER_USER` — defaults to 30
- (optional env) `META_GRAPH_VERSION` — defaults to v19.0
- (optional env) `SIGNATURE_VALIDATION` — `true|false`, defaults true in production

### Out of scope for Phase 1
- The Jarvis Python service itself (FastAPI + Ollama + Whisper) — runs externally
- Removing WAHA — stays wired into wallet, trips, parcel, bus, ride, support, notifications until Phase 3
- The actual booking/order/status executors inside the `/ai/*` routes — currently 501 stubs
- Socket.IO push hooks → Jarvis (Phase 2)
- Incoming webhook handler at `/api/webhook/meta` (Phase 2)

## Jarvis Command Center (admin observability)

Single-pane-of-glass admin console at **`/admin/management/jarvis`** (nav entry under "System & Integrations", `Bot` icon, permission `'settings'`).

### Server-side logger
- `src/lib/jarvis-logger.ts` — `logJarvisEvent({ kind, level, message, route, userId, phone, intent, httpStatus, durationMs, ok, extra })`. Writes to Firestore `jarvis_logs` and bumps `jarvis_metrics/{YYYY-MM-DD}` (`FieldValue.increment`). Also exports `withJarvisLogging(handler, { kind, route, intent })` to wrap any route handler. Skips Firestore writes in dev unless `JARVIS_LOG_PERSIST=1`.
- Already wired into `src/lib/jarvis-auth.ts` (auth rejections), `src/lib/jarvis-rate-limit.ts` (quota exceeded), and `src/app/api/whatsapp/meta-webhook/route.ts` (signature reject + bridge success/non-2xx/forward-fail).

### Firestore collections
- `jarvis_logs/{auto-id}` — fields: `kind` (`webhook|bridge|auth|rate_limit|api|intent`), `level` (`info|warn|error`), `status` (`open|acknowledged|resolved`), `message`, `route`, `userId`, `phone`, `intent`, `httpStatus`, `durationMs`, `ok`, `extra`, `timestamp` (server). Status defaults to `resolved` for `info`, `open` otherwise.
- `jarvis_metrics/{YYYY-MM-DD}` — daily rollup: `total.{kind}`, `level.{level}`, `intent.{name}`, `ok.true`, `ok.false`, `latency.sumMs`, `latency.count`, `updatedAt`.

### Firestore rules + indexes
- Rules block client writes; reads allowed for `isAdmin() || isAccountant()`. Server SDK bypass handles all writes.
- 7 composite indexes on `jarvis_logs`: `kind+ts`, `level+ts`, `status+ts`, `route+ts`, `userId+ts`, `intent+ts`, `kind+level+ts` (timestamp DESC).

### Admin UI features
- 5 stat tiles (Events Today / Errors / Warnings / Success Rate / Avg Latency) sourced from the daily rollup doc (single read).
- 5 tabs: Live Feed (all kinds), API Calls, Bridge (webhook+bridge), Guards (auth+rate_limit), Intents.
- Filter bar: free-text search (route/message/user/phone/intent), level pills (info/warn/error), status pills (open/ack/resolved).
- Per-row actions: Acknowledge, Resolve, Reopen, Delete (`updateDoc`/`deleteDoc` against `jarvis_logs`).
- Top intents chip cloud sourced from `jarvis_metrics.intent` map.

### Builder prompt for the Jarvis Python service
- `JARVIS_BUILDER_PROMPT.md` at the project root contains a copy-paste prompt for the Jarvis Python service builder. It instructs the Python side to install `firebase-admin`, mount its own service-account JSON via `JARVIS_FIREBASE_CREDENTIALS`, and mirror events into the same `jarvis_logs` collection (tagged `source: "jarvis"`). The schema in that doc is byte-compatible with `src/lib/jarvis-logger.ts`.
## Subdomain Routing (Phase 1 of 3)

Multi-panel architecture using role-based subdomains of `eatalyft.cm`.

### Subdomain map (`src/lib/subdomains.ts`)
| Subdomain | Internal path | Required role |
|---|---|---|
| `agency.eatalyft.cm` | `/agency` | `agency` |
| `vendor.eatalyft.cm` | `/vendor` | `vendor` |
| `admin.eatalyft.cm` | `/admin` | `admin` |
| `creators.eatalyft.cm` | `/creators` | `creator` (route TBD) |
| `ledger.eatalyft.cm` | `/ledger` | `accountant` |
| `dispatch.eatalyft.cm` | `/dispatch` | `dispatcher` |

Apex (`eatalyft.cm`) serves users, drivers, agents, and all auth pages (`/login`, `/signup/*`, `/forgot-password`, `/verify-email`).

### Phase 1 — DONE (this commit)
- Deleted dead duplicate `src/middleware.ts` (Next.js was only using root `middleware.ts`).
- Deleted `src/app/accountants/page.tsx` (was a 1-line redirect to `/ledger/account/login`).
- Created `src/lib/subdomains.ts` with `getSubdomain(host)`, `rewriteForSubdomain()`, `legacyApexRedirect()`, `isProtectedPath()`, `SUBDOMAIN_MAP`.
- Rewrote root `middleware.ts` to:
  1. Detect subdomain from `Host` header (production) or `?_subdomain=admin` query param (dev).
  2. Rewrite `subdomain.eatalyft.cm/<path>` → `/<panel>/<path>` internally; pre-prefixed paths pass through unchanged so legacy absolute `<Link>` hrefs keep working.
  3. 301-redirect legacy apex paths (`eatalyft.cm/admin/*` → `admin.eatalyft.cm/*`) — production only.
  4. Auth pages on subdomains 307-redirect to apex (production only).
  5. Merged in cache-control no-store logic (was in dead `src/middleware.ts`).
  6. Added all subdomain origins to CORS allow-list.
  7. Added `*.eatalyft.cm` to CSP `connect-src` for cross-subdomain XHR.
- **No role enforcement yet** — anyone authenticated (or not) can hit any panel.

### Phase 2 — DONE (session cookies)
- Installed `jose` (edge-compatible JWT lib).
- `src/lib/firebase-admin.ts` — centralized `getAdminApp()`, `getAdminAuth()`, `getAdminFirestore()` (replaces duplicated `if (!getApps().length)` pattern).
- `src/lib/session-jwt.ts` — `signSession()`, `verifySession()`, `SESSION_COOKIE = '__eatalyft_session'`, `SESSION_MAX_AGE_SECONDS = 5 days`, `buildCookieAttributes()`. Uses HS256 via `jose`. Cookie domain `.eatalyft.cm` in production, host-only in dev.
- `src/lib/session-client.ts` — `setSessionFromIdToken(idToken)`, `clearSessionCookie()` (browser fetch helpers).
- `src/app/api/auth/session/route.ts` — `POST` verifies Firebase ID token via Admin SDK, loads role from Firestore `users/{uid}.role` (or custom claim), mints HS256 JWT, sets HTTP-only cookie. `DELETE` clears it. Returns 503 with helpful error when secrets missing (graceful degradation).
- `src/firebase/provider.tsx` — switched from `onAuthStateChanged` → `onIdTokenChanged`. Auto-syncs session cookie on login, signup, hourly token refresh, and logout. **Zero changes needed to any of the 14 login pages** — they all benefit automatically.
- `src/lib/logout.ts` — also calls `clearSessionCookie()` explicitly to avoid race with redirect.

### Phase 3 — DONE (enforcement + unauthorized page)
- `SUBDOMAIN_MAP` switched from single `role: string` to `roles: string[]` to handle role aliases:
  - `admin`: `['admin', 'superAdmin', 'super_admin']`
  - `agency`: `['agency', 'agency_manager', 'sub_agent']`
  - `dispatch`: `['dispatch', 'dispatcher']`
  - `vendor`: `['vendor']`, `ledger`: `['accountant']`, `creators`: `['creator']`
- `isRoleAllowed(subdomain, role)` helper added.
- Middleware enforces RBAC on every subdomain page request:
  1. No session cookie → 307 redirect to apex `/login?next=<original-url>`
  2. Cookie present but role not in `SUBDOMAIN_MAP[sub].roles` → 307 redirect to apex `/unauthorized`
  3. Skips `/api/*` and `/_next/*` (those routes have their own auth guards)
- **Graceful degradation**: when `SESSION_JWT_SECRET` is unset, RBAC is bypassed entirely (warn-and-allow). Lets the app keep working through the secret rollout. Activates the moment the secret is added.
- `src/app/unauthorized/page.tsx` — new page with friendly "Access denied" UX, links back home or to re-login.

### Required secrets (Phase 2 + Phase 3 activation)
Both must be set for session cookies + RBAC to actually enforce:
- `SESSION_JWT_SECRET` — random 32+ char string (use `openssl rand -base64 48`)
- `FIREBASE_SERVICE_ACCOUNT_KEY` — full JSON of Firebase Admin service account key

Until both are set, login flows still work normally (Firebase client auth) but no session cookie is minted; subdomain pages remain accessible without role checks.

### Dev workflow
- On localhost there is no real subdomain; use `?_subdomain=admin` (or `vendor`, `agency`, `dispatch`, `ledger`, `creators`) to simulate.
- Legacy apex paths (`/admin/dashboard`, `/vendor/dashboard`) keep working in dev — 301 redirects to subdomains only fire when `NODE_ENV=production`.
- RBAC redirects in dev go to relative `/login` and `/unauthorized` (not absolute apex URLs).

### Optional Phase 4 (future, cosmetic)
- Refactor internal `<Link href="/admin/dashboard">` → `<Link href="/dashboard">` for clean URLs across all 6 panels. Both forms work today thanks to the pass-through rule.
