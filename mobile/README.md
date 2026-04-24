# EataLyft Mobile Apps 

Four Expo/React Native apps sharing a common backend, shared utilities, and design system — built for the Cameroon market.

---

## Apps Overview

| App | Directory | Role | Bundle ID |
|-----|-----------|------|-----------|
| Customer | `mobile/customer/` | End-user super app | `cm.eatalyft.customer` |
| Driver | `mobile/driver/` | Ride & delivery partner | `cm.eatalyft.driver` |
| Vendor | `mobile/vendor/` | Restaurant / store | `cm.eatalyft.vendor` |
| Agent | `mobile/agent/` | Admin / operations | `cm.eatalyft.agent` |

---

## App 1 — Customer (`mobile/customer/`)

The main super app for end users.

**Screens:**
- Welcome / Sign In / Sign Up
- Home Dashboard (all services at a glance)
- Ride Booking (LyftGo) with live driver tracking
- Food Ordering (Eatz) with restaurant listings & cart
- Parcel Delivery booking
- EataPay Wallet with MTN/Orange MoMo top-up
- Notifications center
- Profile & settings

**Required env vars:** `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (for maps)

---

## App 2 — Driver (`mobile/driver/`)

Partner app for ride drivers and delivery agents.

**Screens:**
- Welcome / Sign In / Driver Registration (with KYC fields)
- Live Map Dashboard with Online/Offline toggle
- Ride Request pop-up (accept/reject with countdown timer)
- Active Ride screen with step-by-step action buttons
- Trip History with earnings breakdown
- Earnings Dashboard (Today / Week / Month / All Time)
- Driver Profile

**Key features:**
- Real-time GPS streaming via Socket.IO every 3 seconds
- Automatic ride request pop-up on new assignment
- Location tracking starts when driver goes online

---

## App 3 — Vendor (`mobile/vendor/`)

Restaurant and store management app.

**Screens:**
- Welcome / Vendor Sign In
- Dashboard with store open/close toggle
- Orders list with status filtering (Pending / Preparing / Ready / etc.)
- Order Detail with item breakdown and payout info
- Menu Management (add / toggle availability / delete items)
- Add Menu Item screen
- Analytics Dashboard (revenue, top items, completion rate)
- Store Profile

---

## App 4 — Agent (`mobile/agent/`)

**Delivery agent** app for partners that pick up and drop off food orders and parcels.

> The previous version of this README described the agent app as an admin/operations console. That console actually lives in the **web app** under `/admin`, `/dispatch`, and `/agency`. This native app is purely for delivery partners on the road.

**Screens:**
- Welcome
- Agent Sign In (role-gated — only `role: 'agent'` accounts allowed)
- Live Dashboard with online/offline toggle + real-time food/parcel request modal (30-second accept window)
- Active Deliveries
- History
- Order Detail (food pickup + delivery flow)
- Parcel Detail (parcel pickup + delivery flow)
- Notifications center
- Agent Profile & sign out

**Key features:**
- Role-gated login — non-agent accounts are signed out immediately
- Real-time GPS streaming via Socket.IO when online
- Push notification + in-app modal on new delivery assignments
- One-tap status updates (picked up / delivered)

**Onboarding new agents:** create the user via the web `/admin/management/users` portal and set `role: 'agent'`, `status: 'active'`. There is no in-app registration screen.

---

## Shared Layer (`mobile/shared/`)

All four apps import from this shared directory using relative paths (`../../shared/`).

| File | Purpose |
|------|---------|
| `firebase.ts` | Firebase Auth, Firestore, RTDB initialization |
| `api.ts` | Authenticated API client + all endpoint functions |
| `socket.ts` | Socket.IO client with auto-reconnection |
| `store.ts` | Zustand global state (Auth, Ride, Cart, Order, Wallet, Notifications, Driver) |
| `hooks.ts` | React hooks: auth, realtime data, location, socket, FCM registration |
| `theme.ts` | Design tokens: Colors, Fonts, Spacing, BorderRadius, Shadow |
| `types.ts` | Full TypeScript type definitions for all entities |
| `utils.ts` | formatCurrency, formatDate, getStatusColor, estimateFare, etc. |

---

## Environment Variables

Copy `.env.example` to `.env` in each app directory before running:

```bash
cp mobile/customer/.env.example mobile/customer/.env
cp mobile/driver/.env.example   mobile/driver/.env
cp mobile/vendor/.env.example   mobile/vendor/.env
cp mobile/agent/.env.example    mobile/agent/.env
```

### All Apps

```env
EXPO_PUBLIC_API_URL=https://eatalyft.cm           # Main Next.js backend URL
EXPO_PUBLIC_WS_URL=https://eatalyft.cm            # WebSocket server URL
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_DATABASE_URL=
```

### Customer & Driver Only

```env
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=                  # Google Maps JavaScript & Mobile SDK key
```

---

## Setup & Local Development

### Prerequisites

- Node.js 18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/): `npm install -g expo-cli`
- [EAS CLI](https://docs.expo.dev/eas-update/getting-started/) (for builds): `npm install -g eas-cli`
- Android Studio (Android emulator) or Xcode (iOS simulator)
- Physical device with Expo Go app (quickest start)

### Install & Run Each App

```bash
# Customer App
cd mobile/customer
npm install
cp .env.example .env     # Fill in your values
npx expo start

# Driver App
cd mobile/driver
npm install
cp .env.example .env
npx expo start

# Vendor App
cd mobile/vendor
npm install
cp .env.example .env
npx expo start

# Agent App
cd mobile/agent
npm install
cp .env.example .env
npx expo start
```

Open on device: scan the QR code with Expo Go, or press `a` for Android emulator / `i` for iOS simulator.

---

## Backend API Reference

All APIs are served from the main Next.js backend (`EXPO_PUBLIC_API_URL`).  
Authentication is done via Firebase ID Token in the `Authorization: Bearer <token>` header.

### Auth

```
POST /api/auth/fcm-token          Register FCM push notification token
```

### Rides

```
POST /api/rides/request           Customer requests a ride
POST /api/rides/accept            Driver accepts ride
POST /api/rides/arrived           Driver marks arrival at pickup
POST /api/rides/start             Driver starts the ride
POST /api/rides/complete          Complete ride + settle payment
POST /api/rides/cancel            Cancel ride
POST /api/rides/fetch             Get ride details by ID
```

### Food / Orders

```
POST /api/services/food/create         Create food order
POST /api/services/food/fetch          Get order details
POST /api/services/food/vendor-ready   Vendor marks order ready for pickup
POST /api/services/food/complete       Agent marks order delivered
POST /api/services/food/admin-assign   Agent assigns a delivery person
```

### Parcels

```
POST /api/services/parcel/create       Book a parcel delivery
POST /api/services/parcel/complete     Mark parcel as delivered
POST /api/services/parcel/admin-assign Agent assigns a driver to parcel
```

### Payments (MTN / Orange MoMo via MeSomb)

```
POST /api/payments/initiate       Initiate mobile money payment
POST /api/payments/status         Check payment transaction status
```

### Services (Handyman / Nanny / etc.)

```
POST /api/services/create         Book a home service
POST /api/services/complete       Mark service as completed
POST /api/services/assign         Assign provider to a service request
```

### Admin (Agent)

```
GET  /admin/users                 List all users (web dashboard)
POST /admin/approve-driver        Approve driver registration
GET  /admin/analytics             Platform revenue & usage stats
```

---

## Real-time Events (Socket.IO)

The WebSocket server runs separately (`npm run websocket` in the project root).

### Customer receives:
- `ride_request_update` — Ride status changes
- `driver_location` — Driver GPS coordinates (lat/lng)
- `order_status_update` — Food order status updates

### Driver receives:
- `ride_request` — New ride request to accept/reject (20-second window)

### Vendor receives:
- `order_created` — New food order notification

### Agent receives:
- `agent_alert` — Platform-wide alerts and assignment notifications

### All roles:
- `sendNotification` — General platform push notifications

---

## Building for Production

### Prerequisites — EAS Build Setup

1. Create an [Expo account](https://expo.dev) and log in:
   ```bash
   eas login
   ```
2. Initialize EAS in each app directory:
   ```bash
   cd mobile/customer && eas init
   cd mobile/driver && eas init
   cd mobile/vendor && eas init
   cd mobile/agent && eas init
   ```
3. Update `extra.eas.projectId` in each `app.json` with your EAS project ID.

4. For Android: place your `google-services.json` in each app root.  
   For iOS: place your `GoogleService-Info.plist` in each app root.

### Android Build

```bash
cd mobile/customer   # or driver / vendor / agent
eas build --platform android --profile production
```

Output: signed `.aab` for Google Play Store upload.

For a quick APK (sideloading / testing):
```bash
eas build --platform android --profile preview
```

### iOS Build

```bash
cd mobile/customer   # or driver / vendor / agent
eas build --platform ios --profile production
```

Output: signed `.ipa` for App Store Connect upload.

> **Requires:** Apple Developer account, valid provisioning profiles and certificates (managed automatically by EAS).

### Build All Apps at Once

```bash
# From each app directory:
eas build --platform all --profile preview
```

---

## EAS Build Profiles (`eas.json`)

Create an `eas.json` in each app directory:

```json
{
  "cli": { "version": ">= 5.0.0" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {
      "android": { "buildType": "aab" },
      "ios": { "credentialsSource": "remote" }
    }
  },
  "submit": {
    "production": {}
  }
}
```

---

## Submitting to App Stores

### Google Play Store

1. Build production AAB: `eas build --platform android --profile production`
2. Go to [Google Play Console](https://play.google.com/console)
3. Create four separate apps:
   - EataLyft (customer) — `cm.eatalyft.customer`
   - EataLyft Driver — `cm.eatalyft.driver`
   - EataLyft Vendor — `cm.eatalyft.vendor`
   - EataLyft Agent — `cm.eatalyft.agent`
4. Upload the `.aab` to each app's internal testing track
5. Fill store listing, screenshots, content rating, and publish

Or use EAS Submit:
```bash
eas submit --platform android
```

### Apple App Store

1. Build production IPA: `eas build --platform ios --profile production`
2. Go to [App Store Connect](https://appstoreconnect.apple.com)
3. Create four separate app records with matching bundle IDs
4. Upload via Transporter or EAS Submit:
   ```bash
   eas submit --platform ios
   ```
5. Fill metadata, screenshots (required sizes), and submit for review

> **Note:** Each of the 4 apps needs its own App Store listing and review.

---

## OTA Updates (Over-the-Air)

Use EAS Update to push JavaScript/asset changes without a full store release:

```bash
cd mobile/customer
eas update --branch production --message "Fix ride booking flow"
```

> OTA updates do **not** work for native code changes (new packages, permissions). Those require a full build + store submission.

---

## Firebase Setup Checklist

Complete these steps before running any app:

- [ ] Create a Firebase project at [firebase.google.com](https://firebase.google.com)
- [ ] Enable **Authentication** → Email/Password provider
- [ ] Create **Firestore Database** (start in production mode)
- [ ] Enable **Realtime Database** (for driver location streaming)
- [ ] Enable **Cloud Messaging** (FCM for push notifications)
- [ ] Download `google-services.json` (Android) and `GoogleService-Info.plist` (iOS) and place in each app root
- [ ] Add Firebase config values to each app's `.env` file
- [ ] Set up Firestore security rules (see below)

### Firestore Security Rules (Minimal)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == userId;
    }
    match /rides/{rideId} {
      allow read, write: if request.auth != null;
    }
    match /food_orders/{orderId} {
      allow read, write: if request.auth != null;
    }
    match /parcels/{parcelId} {
      allow read, write: if request.auth != null;
    }
    match /vendors/{vendorId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == vendorId;
    }
    match /wallets/{userId} {
      allow read: if request.auth.uid == userId;
      allow write: if false; // server-side only
    }
    match /notifications/{notifId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## User Roles & Firestore Schema

Each user document in `users/{uid}` must have a `role` field. Apps enforce role-based access at login:

| Role | App | Status Field |
|------|-----|-------------|
| `user` | Customer | `active` / `suspended` |
| `driver` | Driver | `active` / `pending_approval` / `suspended` |
| `vendor` | Vendor | `active` / `pending_approval` / `suspended` |
| `agent` | Agent | `active` |
| `handyman` | — | `active` / `pending_approval` |

To create an agent account: register via Firebase Auth, then manually set `role: "agent"` and `status: "active"` in Firestore.

---

## Architecture Notes

- **Auth Guard**: Each app checks user role on login. Mismatched roles are signed out immediately.
- **Firestore Real-time**: All live data uses `onSnapshot` listeners via `useRealtimeDoc` / `useRealtimeCollection` hooks.
- **Location Tracking**: Drivers' GPS is streamed via Socket.IO every 3 seconds when online.
- **FCM Push Notifications**: Registered on app start for all roles via `registerFcmToken`.
- **Earnings Split**: Platform takes 25%, service providers receive 75% (enforced server-side).
- **Payment**: MTN MoMo & Orange Money via MeSomb SDK; wallet top-ups trigger server-side balance updates.
- **OTA-safe**: All screens are JS-only. Native builds are needed only for new permissions or packages.

---

## Full Folder Structure

```
mobile/
├── shared/
│   ├── api.ts          Authenticated API layer (all endpoints)
│   ├── firebase.ts     Firebase init (Auth, Firestore, RTDB)
│   ├── hooks.ts        Auth, realtime, location, socket, FCM hooks
│   ├── socket.ts       Socket.IO client with reconnection logic
│   ├── store.ts        Zustand stores (Auth, Ride, Cart, Order, Wallet, Notifications, Driver)
│   ├── theme.ts        Design tokens (Colors, Fonts, Spacing, BorderRadius, Shadow)
│   ├── types.ts        TypeScript types for all entities
│   └── utils.ts        formatCurrency, formatDate, getStatusColor, estimateFare, etc.
│
├── customer/
│   ├── app/
│   │   ├── _layout.tsx             Root layout (auth listener, splash, gesture handler)
│   │   ├── (auth)/
│   │   │   ├── index.tsx           Welcome screen
│   │   │   ├── login.tsx           Sign in
│   │   │   └── register.tsx        Sign up
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx         Tab bar (Home, Rides, Food, Wallet, Profile)
│   │   │   ├── index.tsx           Home dashboard
│   │   │   ├── rides.tsx           Ride booking
│   │   │   ├── food.tsx            Restaurant listings
│   │   │   ├── wallet.tsx          EataPay wallet
│   │   │   └── profile.tsx         Profile & settings
│   │   ├── ride/[id].tsx           Live ride tracking
│   │   ├── food/[restaurantId].tsx Restaurant menu & cart
│   │   ├── parcel/index.tsx        Parcel booking
│   │   └── notifications.tsx       Notification center
│   ├── .env.example
│   ├── app.json                    Expo config (bundle: cm.eatalyft.customer)
│   ├── babel.config.js
│   ├── package.json
│   └── tsconfig.json
│
├── driver/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── (auth)/
│   │   │   ├── index.tsx           Welcome
│   │   │   ├── login.tsx           Sign in
│   │   │   └── register.tsx        Registration + KYC fields
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx         Tab bar (Dashboard, Trips, Earnings, Profile)
│   │   │   ├── index.tsx           Live map dashboard + ride request modal
│   │   │   ├── trips.tsx           Trip history
│   │   │   ├── earnings.tsx        Earnings breakdown
│   │   │   └── profile.tsx         Driver profile
│   │   └── ride/[id].tsx           Active ride management screen
│   ├── .env.example
│   ├── app.json                    Expo config (bundle: cm.eatalyft.driver)
│   ├── babel.config.js
│   ├── package.json
│   └── tsconfig.json
│
├── vendor/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── (auth)/
│   │   │   ├── index.tsx           Welcome
│   │   │   └── login.tsx           Sign in
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx         Tab bar (Dashboard, Orders, Menu, Analytics, Profile)
│   │   │   ├── index.tsx           Dashboard + pending orders
│   │   │   ├── orders.tsx          Orders list with filters
│   │   │   ├── menu.tsx            Menu item management
│   │   │   ├── analytics.tsx       Revenue & sales analytics
│   │   │   └── profile.tsx         Vendor profile
│   │   ├── order/[id].tsx          Order detail + accept/reject/ready
│   │   └── menu/add.tsx            Add new menu item
│   ├── .env.example
│   ├── app.json                    Expo config (bundle: cm.eatalyft.vendor)
│   ├── babel.config.js
│   ├── package.json
│   └── tsconfig.json
│
└── agent/
    ├── app/
    │   ├── _layout.tsx
    │   ├── (auth)/
    │   │   ├── _layout.tsx         Auth guard (role: agent only)
    │   │   ├── index.tsx           Agent welcome screen
    │   │   └── login.tsx           Role-verified sign in
    │   ├── (tabs)/
    │   │   ├── _layout.tsx         Tab bar (Dashboard, Users, Operations, Approvals, Profile)
    │   │   ├── index.tsx           Live ops dashboard with stats + alerts
    │   │   ├── users.tsx           User management (search, filter, suspend)
    │   │   ├── operations.tsx      Live rides / orders / parcels monitor
    │   │   ├── approvals.tsx       KYC registration approval queue
    │   │   └── profile.tsx         Agent profile + sign out
    │   ├── user/[id].tsx           Full user detail + history + status controls
    │   ├── ride/[id].tsx           Ride detail + cancel
    │   ├── order/[id].tsx          Order detail + assign agent
    │   ├── parcel/[id].tsx         Parcel detail + assign driver
    │   └── notifications.tsx       Notification center
    ├── .env.example
    ├── app.json                    Expo config (bundle: cm.eatalyft.agent)
    ├── babel.config.js
    ├── package.json
    └── tsconfig.json
```

---

## Common Issues & Fixes

| Problem | Solution |
|---------|---------|
| `Firebase: Error (auth/api-key-not-valid)` | Check `.env` Firebase config values |
| Socket.IO not connecting | Ensure `EXPO_PUBLIC_WS_URL` is set and WebSocket workflow is running |
| Location permission denied | Accept permission prompt; check iOS `infoPlist` in `app.json` |
| Agent login shows "Access Denied" | Ensure Firestore user doc has `role: "agent"` |
| Build fails with native errors | Run `npx expo prebuild --clean` before EAS build |
| Push notifications not arriving | Verify FCM `google-services.json` is in app root, check FCM API enabled |
| App crashes on startup | Check all Firebase env vars are populated correctly |
