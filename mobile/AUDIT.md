# EataLyft Mobile Workspace — Audit (April 2026)

This document is the source-of-truth for what is built, what is partial, and what is missing across the four mobile apps in `mobile/`.

---

## App map

| App | Path | Role | Bundle ID | Status |
|---|---|---|---|---|
| Customer | `mobile/customer/` | End-user super app | `cm.eatalyft.customer` | **Functional** |
| Driver | `mobile/driver/` | Ride driver | `cm.eatalyft.driver` | **Functional** |
| Vendor | `mobile/vendor/` | Restaurant / store | `cm.eatalyft.vendor` | **Functional** |
| Agent | `mobile/agent/` | Delivery agent (food + parcel) | `cm.eatalyft.agent` | **Functional** |

> **Note:** the `agent` app is a **delivery agent** app (pickup/dropoff for food orders and parcels). The earlier README claimed it was an admin/operations console — that was incorrect. The admin/operations console lives in the **web app** under `/admin`, `/dispatch`, and `/agency`.

---

## Customer app (`mobile/customer/`)

| Feature | Status | Notes |
|---|---|---|
| Welcome / Sign In / Sign Up | ✅ Built | Email/password via Firebase Auth |
| Onboarding (3 slides) | ✅ Built | `app/(auth)/onboarding.tsx` |
| Home dashboard with service tiles | ✅ Built | Bus, Hotel, LyftCare wired |
| Notifications center | ✅ Built | `app/notifications.tsx` |
| Profile & settings | ✅ Built | |
| Wallet (EataPay) | ✅ Built | `app/(tabs)/wallet.tsx` (display + topup CTA) |
| Ride booking (LyftGo) | ✅ Built | `app/(tabs)/rides.tsx` + `app/ride/[id].tsx` (live tracking) |
| Food (Eatz) | ✅ Built | `app/(tabs)/food.tsx` + `app/food/[restaurantId].tsx` |
| Parcel | ✅ Built | `app/parcel/index.tsx` |
| **Bus booking + QR ticket** | ✅ **NEW** | `app/bus/index.tsx`, `[tripId]/seats.tsx`, `checkout.tsx`, `ticket/[bookingId].tsx` |
| Hotel booking | 🟡 Stub | Native flow not built; opens web fallback |
| Handyman / Nanny (LyftCare) | 🟡 Stub | Native flow not built; opens web fallback |
| Grocery / Pharmacy / Car rental | ❌ Not started | Tiles greyed-out (no route) |
| Splash screen | ✅ Configured | `app.json` `splash` (placeholder PNG) |
| Push notifications | ✅ Wired | `expo-notifications` + Firebase FCM token registration |
| Live driver location | ✅ Wired | Socket.IO `driver_location` events |

---

## Driver app (`mobile/driver/`)

| Feature | Status | Notes |
|---|---|---|
| Welcome / Sign In / KYC registration | ✅ Built | 2-step register with vehicle type & plate |
| Online/Offline toggle | ✅ Built | Triggers location streaming |
| Live map dashboard + ride request modal | ✅ Built | 30-second accept/reject countdown |
| Active ride screen (arrived / start / complete) | ✅ Built | `app/ride/[id].tsx` |
| Trip history | ✅ Built | |
| Earnings dashboard (Today / Week / Month) | ✅ Built | |
| Profile | ✅ Built | |
| GPS streaming (3s interval) | ✅ Wired | `useLocationTracking` hook |
| Background location | 🟡 Partial | `expo-task-manager` installed; not yet wired to a background task |
| Payout request UI | ❌ Missing | Earnings shown but no in-app payout request |

---

## Vendor app (`mobile/vendor/`)

| Feature | Status | Notes |
|---|---|---|
| Welcome / Sign In | ✅ Built | |
| Vendor registration | ✅ **NEW** | `app/(auth)/register.tsx` (2-step KYC) |
| Dashboard with store open/close | ✅ Built | |
| Orders list with filters | ✅ Built | |
| Order detail + accept/reject/ready | ✅ Built | |
| Menu management (add / toggle / delete) | ✅ Built | |
| Add menu item | ✅ Built | |
| Analytics (revenue, top items) | ✅ Built | |
| Profile | ✅ Built | |
| FCM order notifications | ✅ Wired | |

---

## Agent app (`mobile/agent/`) — Delivery Agent

| Feature | Status | Notes |
|---|---|---|
| Welcome / Sign In | ✅ Built | |
| Live dashboard with online toggle | ✅ Built | Real-time food + parcel request modal |
| Active deliveries | ✅ Built | `app/(tabs)/deliveries.tsx` |
| History | ✅ Built | |
| Profile | ✅ Built | |
| Notifications center | ✅ Built | |
| Order detail | ✅ Built | |
| Parcel detail | ✅ Built | |
| Agent registration | ❌ Missing | Currently sign-in-only; agents are onboarded via the web `/admin` portal |
| Payout requests | ❌ Missing | |

---

## Shared layer (`mobile/shared/`)

| Module | Status |
|---|---|
| `firebase.ts` (Auth, Firestore, RTDB) | ✅ Solid |
| `api.ts` (typed fetch + ride/food/parcel/payment/services) | ✅ Solid |
| `socket.ts` (Socket.IO client + reconnection) | ✅ Solid |
| `hooks.ts` (auth listener, realtime, location, FCM) | ✅ Solid |
| `store.ts` (Zustand: Auth, Ride, Cart, Order, Wallet, Notifications, Driver, Agent) | ✅ Solid |
| `theme.ts` (Colors, Fonts, Spacing, BorderRadius, Shadow) | ✅ Solid |
| `types.ts` | ✅ Solid |
| `utils.ts` (formatCurrency, formatDate, getStatusColor, estimateFare) | ✅ Solid |

---

## Integration status

| Integration | Status | Where it's wired |
|---|---|---|
| **Firebase Auth** (email/password) | ✅ Live | `shared/firebase.ts`, `(auth)/login.tsx`, `register.tsx` |
| **Firebase Firestore** | ✅ Live | All apps via `useRealtimeDoc` / `useRealtimeCollection` |
| **Firebase RTDB** (driver locations) | ✅ Live | `shared/firebase.ts` (`rtdb` export) |
| **Firebase Cloud Messaging (FCM)** | ✅ Live | `expo-notifications` + `POST /api/auth/fcm-token` from `useFcmRegister` hook |
| **Google Maps** | ✅ Live | `react-native-maps` in customer & driver |
| **Mesomb (MTN/Orange MoMo)** | ✅ Live (via web API) | Customer wallet & checkout call `/api/payments/initiate` (web backend handles Mesomb SDK + signing) |
| **Mailgun email** | ✅ Live (server-side) | Web backend sends transactional emails (booking confirmations etc.); mobile has no direct dep |
| **WhatsApp deep-link** | 🟡 Partial | Customer support deep-links; Business API not wired |
| **Socket.IO live updates** | ✅ Live | `shared/socket.ts` connects to web `/ws` |

---

## Infrastructure

| Item | Status |
|---|---|
| `.env.example` per app | ✅ **NEW** |
| `eas.json` per app (development / preview / production) | ✅ **NEW** |
| `assets/` placeholders (icon, adaptive-icon, splash, notification-icon, favicon) | ✅ **NEW** (replace with branded assets before store submission) |
| `google-services.json` (Android FCM) | ❌ Required per app — must be added per-environment by the maintainer |
| `GoogleService-Info.plist` (iOS FCM) | ❌ Same |
| EAS project IDs (`extra.eas.projectId` in app.json) | ❌ Replace `YOUR_EAS_PROJECT_ID` after `eas init` |

See `mobile/BUILD_DEPLOY_GUIDE.md` for end-to-end TestFlight + Play Store steps.

---

## Recently closed gaps (April 2026 follow-up)

- ✅ **Background location** for driver + agent — `mobile/shared/backgroundLocation.ts` (TaskManager + foreground service notification + RTDB write).
- ✅ **Payout request UI** — driver (`/payout`) and agent (`/payout`); writes to Firestore `payoutRequests`.
- ✅ **Shared UX polish components** — `HapticButton`, `Skeleton`, `EmptyState` in `mobile/shared/components/`.
- ✅ **Cross-service unified history** for customer — `mobile/customer/app/history/index.tsx` (rides + food + parcels + bus on one timeline).

## Recommended next priorities

1. Replace placeholder PNG assets in `mobile/<app>/assets/` with branded artwork.
2. Add `google-services.json` and `GoogleService-Info.plist` for each of the 4 apps.
3. Run `eas init` in each app and update `extra.eas.projectId` in `app.json`.
4. Build native bus booking flow on the agency side already exists in the web app — reuse those Firestore collections (`busTrips`, `busBookings`).
5. Wire payout requests UI in driver + agent.
6. Replace Hotel & LyftCare web stubs with native screens once the backing APIs are stabilised.
