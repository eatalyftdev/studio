# EataLyft Customer Mobile App — API Specification & Audit

> **Living document.** This spec tracks every mobile-facing API endpoint, mobile route, Firestore collection, and client-side API wrapper used by the `mobile/customer` Expo app. Update this file whenever routes, signatures, auth patterns, or Firestore collections change.

---

## 1. Platform & Device Compatibility

| Property | Value |
|----------|-------|
| Framework | Expo SDK 58 + React Native 0.88.2 + React 19.3 + Expo Router 58 |
| App name / slug | EataLyft / `eatalyft-customer` |
| Version | 1.0.0 |
| iOS bundle ID | `cm.eatalyft.customer` |
| Android package | `cm.eatalyft.customer` |
| Deep link scheme | `eatalyft` |
| Firebase project | `eatalyft-d0038` |
| Production web API base URL | `https://eatalyft.cm` (override via `EXPO_PUBLIC_API_URL`) |
| WebSocket URL | `https://eatalyft.cm` (override via `EXPO_PUBLIC_WS_URL`) |

### Layout Rules
- `SafeAreaView` from `react-native-safe-area-context` only (never from `react-native`).
- Responsive flex/percentage grids; `useWindowDimensions()` for tablets/iPads.
- Dynamic font scaling, keyboard-avoiding forms, dark/light status bar contrast.

### Startup Flow
1. Stitch Onboarding carousel on first launch (AsyncStorage/SecureStore flag `hasSeenOnboarding`).
2. `(auth)` — Welcome → Login / Signup → OTP / Biometric.
3. Authenticated via **Firebase JS SDK Auth** → `(tabs)` — Home, Wallet, Bus, Services, Profile.
4. **Removed legacy routes:** `ride/[id]`, `food/[restaurantId]`, `parcel/index`, `food`, `rides` are NOT declared or linked.

---

## 2. Mobile App Routes (Expo Router)

### (auth) — Authentication
| File | Route | Purpose |
|------|-------|---------|
| `(auth)/_layout.tsx` | /(auth) | Auth layout |
| `(auth)/index.tsx` | /(auth) | Auth index |
| `(auth)/login.tsx` | /(auth)/login | Login screen |
| `(auth)/register.tsx` | /(auth)/register | Registration screen |
| `(auth)/onboarding.tsx` | /(auth)/onboarding | Onboarding carousel |
| `(auth)/biometric.tsx` | /(auth)/biometric | Biometric setup |

### (tabs) — Main Navigation
| File | Route | Purpose |
|------|-------|---------|
| `(tabs)/_layout.tsx` | /(tabs) | Tab layout |
| `(tabs)/index.tsx` | /(tabs) | Home tab |
| `(tabs)/bus.tsx` | /(tabs)/bus | Bus tab |
| `(tabs)/wallet.tsx` | /(tabs)/wallet | Wallet tab |
| `(tabs)/services.tsx` | /(tabs)/services | Services tab |
| `(tabs)/profile.tsx` | /(tabs)/profile | Profile tab |

### signup — Phone/PIN/Profile Flow
| File | Route |
|------|-------|
| `signup/_layout.tsx` | /signup |
| `signup/phone.tsx` | /signup/phone |
| `signup/otp.tsx` | /signup/otp |
| `signup/pin.tsx` | /signup/pin |
| `signup/profile.tsx` | /signup/profile |

### Standalone Routes (root)
| File | Route |
|------|-------|
| `_layout.tsx` | / |
| `onboarding.tsx` | /onboarding |
| `verification.tsx` | /verification |
| `stitch-preview.tsx` | /stitch-preview |
| `notifications.tsx` | /notifications |
| `contacts.tsx` | /contacts |
| `activity.tsx` | /activity |

### Feature Routes
| File | Route |
|------|-------|
| `wallet/send.tsx` | /wallet/send |
| `wallet/convert.tsx` | /wallet/convert |
| `account/delete.tsx` | /account/delete |
| `account/currency.tsx` | /account/currency |
| `kyc/index.tsx` | /kyc |
| `hotel/index.tsx` | /hotel |
| `hotel/search.tsx` | /hotel/search |
| `hotel/[hotelId].tsx` | /hotel/[hotelId] |
| `history/index.tsx` | /history |
| `bus/index.tsx` | /bus |
| `bus/checkout.tsx` | /bus/checkout |
| `bus/[tripId]/seats.tsx` | /bus/[tripId]/seats |
| `bus/ticket/[bookingId].tsx` | /bus/ticket/[bookingId] |
| `services/index.tsx` | /services |
| `giftcards/redeem.tsx` | /giftcards/redeem |
| `boxo/[appId].tsx` | /boxo/[appId] |

---

## 3. Authentication & Security

### Auth Provider: Firebase JS SDK (single source of truth)
- **Client:** `mobile/shared/firebase.ts` — initializes Firebase client app with `EXPO_PUBLIC_*` env vars.
  - Exports `auth` (Firebase Auth with AsyncStorage persistence on React Native), `db` (Firestore), `rtdb` (Realtime Database).
- **Server:** `src/lib/firebase-admin.ts` — Firebase Admin SDK for Next.js API routes.
- **Do NOT mix** with `restAuth.ts` for primary auth (legacy fallback only).

### Auth Header
Every authenticated request to the Next.js backend must include:
```
Authorization: Bearer <firebase-id-token>
```

### Auth Patterns (Backend Guard Functions)

| Pattern | Guard | Header/Token | Used By |
|---------|-------|--------------|---------|
| Firebase Bearer Token | `verifyToken(request)` | `Authorization: Bearer <Firebase ID Token>` | v2/auth/me, payments/maviance/*, kyc/didit/status, whatsapp/*, data/wallet, shop/wallet, settings |
| JARVIS Service Key | `guardJarvisRequest(req)` | `JARVIS_SERVICE_KEY` header | v1/rides/*, v1/parcels/*, v1/orders/* (service-to-service, NOT mobile) |
| Admin Role | `withAuth` | Firebase Bearer + role check | elyft/send (admin only) |
| Session Cookie | `verifySession` | Encrypted cookie | shop/wallet, data/wallet (fallback) |
| Public | None | None | fx/rates, fx/quote, gift-cards, firebase-config, status, subscribe, health/*, locations, webhooks/* |

### Money / Payment Safety Rule
- Zero client-side balance calculations or fake/simulated success states.
- Every financial mutation (wallet transfer, deposit, withdrawal, bus booking, Boxo payment, gift card redeem) must send an **idempotency key** header or body field.

### PIN / Biometric (Server-Verified)
- Safe PIN is set and verified through `POST /api/user/security/pin`.
- Firestore stores only a per-user salted PBKDF2-SHA256 verifier at `users/{uid}/security/credentials`; plaintext PIN is never persisted.
- Firestore client rules must deny all direct reads/writes to the credentials document.
- The server enforces three failed attempts followed by a 30-second lockout.
- Withdrawals and P2P transfers verify the PIN on the server before the financial mutation.
- Device biometrics are a local device-unlock convenience only; they are not a server authorization credential.
- Auth timestamp: `eatalyft_last_auth` in SecureStore.

---

## 4. Mobile-Facing API Endpoints

### 4.1 Authentication (v2)

| Method | Endpoint | Auth | Body | Response |
|--------|----------|------|------|----------|
| POST | `/api/v2/auth/login` | Public | `{ email, password, role? }` | `{ accessToken, refreshToken, expiresIn, role, uid, user }` |
| POST | `/api/v2/auth/signup` | Public | `{ role, fullName, email, phone, password, ... }` | `{ accessToken, refreshToken, expiresIn, role, uid }` (201) |
| GET | `/api/v2/auth/me` | Firebase Bearer | — | `{ uid, role, email, fullName, phone, status, profile, wallet }` |
| POST | `/api/v2/auth/refresh` | Public | `{ refreshToken }` | `{ accessToken, refreshToken, expiresIn, role, uid }` |
| POST | `/api/v2/auth/logout` | Firebase Bearer | `{ allDevices? }` | `{ ok: true, message }` |

### 4.2 Wallet & Payments

| POST | `/api/wallet/send` | Firebase Bearer + server-verified Safe PIN | `{ recipientWalletId, amountMinor, pin, note?, idempotencyKey }` | `{ success, status, reference, transactionId, recipientTransactionId }` | Firestore atomic P2P ledger mutation; XAF only; fee currently zero |
| Method | Endpoint | Auth | Body/Query | Response | Notes |
|--------|----------|------|------------|----------|-------|
| GET | `/api/v1/wallet/balance` | Firebase Bearer | — | `{ balance, currency }` | |
| POST | `/api/v1/wallet/pay` | Firebase Bearer | `{ amount, payeeId, idempotencyKey }` | `{ success, transactionId }` | Idempotency required |
| GET | `/api/v1/wallet/transactions` | Firebase Bearer | — | `{ transactions: [...] }` | |
| POST | `/api/payments/maviance/deposit` | Firebase Bearer | `{ phone, amountMinor, operator, country?, callbackUrl?, reference?, metadata? }` | `{ transactionId, ptn, status, redirectUrl, amountMinor }` | Cash-in |
| POST | `/api/payments/maviance/withdraw` | Firebase Bearer + KYC verified + server-verified PIN | `{ phone, amountMinor, operator, country?, callbackUrl?, reference?, metadata?, pin }` | `{ transactionId, ptn, status, amountMinor }` | KYC required (403 otherwise) |
| POST | `/api/payments/maviance/verify` | Firebase Bearer | `{ country, operator, phone, direction }` | subscriber verification result | direction: 'deposit' \| 'withdrawal' |
| GET | `/api/payments/maviance/status` | Firebase Bearer | `?transactionId=` or `?ptn=` | `{ transactionId, ptn, status, amountMinor, feeMinor, netAmountMinor }` | |
| GET | `/api/payments/maviance/countries` | Public | — | `{ countries, defaultCountry: 'CM', baseCurrency: 'XAF' }` | |
| GET | `/api/payments/maviance/callback` | Public | `?transactionId, ?ptn, ?status, ?amount` | 302 redirect | Frontend result page |

### 4.3 FX (Foreign Exchange)

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/api/fx/rates` | Public | `{ pivot, rates: [{base, quote, rate, source, fetchedAt, isManualOverride}], count, stale, degraded, lastRefresh }` |
| POST | `/api/fx/quote` | Public | `{ quote }` or `{ error: 'QUOTE_EXPIRED', newQuote }` (409) |
| POST | `/api/fx/preference` | Firebase Bearer | `{ success }` | Save preferred display currency |
| POST | `/api/fx/detect` | Firebase Bearer | `{ region, currency }` | Detect user region/currency |
| GET | `/api/fx/currencies` | Public | Supported currencies catalog |

### 4.4 Bus & Travel

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/api/public/trips` | Public | Live bus trips from Firestore (`bus_trips`) |
| GET | `/api/public/travel-deals` | Public | Featured Cameroon travel deals (`travel_deals`) |
| GET | `/api/public/top-cities` | Public | Top cities with images (`top_cities`) |
| GET | `/api/public/service-media` | Public | Dynamic service banners/media |

### 4.5 Hotels & Stays

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/api/hotels/search` | Public | Search hotels & stays |
| GET | `/api/hotels/[id]` | Public | Hotel details & rooms |
| POST | `/api/hotels/hold` | Firebase Bearer | Place temporary room hold |
| POST | `/api/hotels/book` | Firebase Bearer | Confirm hotel booking |
| GET | `/api/hotels/trips` | Firebase Bearer | User's hotel bookings |
| POST | `/api/hotels/bookings/[id]/cancel` | Firebase Bearer | Cancel booking |
| POST | `/api/hotels/bookings/[id]/review` | Firebase Bearer | Submit hotel review |

### 4.6 Gift Cards & Boxo

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| POST | `/api/giftcards/redeem` | Firebase Bearer | Submit gift card redemption (`XAF`/`USD`/`EUR`) |
| POST | `/api/boxo/service-orders/[id]/pay` | Firebase Bearer | Pay for Boxo mini-app / international bill order |

### 4.7 Chat & Support

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET/POST | `/api/chat/conversations` | Firebase Bearer | List or start conversation thread |
| GET/POST | `/api/chat/conversations/[id]/messages` | Firebase Bearer | Fetch or send messages |
| POST | `/api/chat/conversations/[id]/read` | Firebase Bearer | Mark thread as read |
| POST | `/api/chat/conversations/[id]/report` | Firebase Bearer | Report a conversation |

### 4.8 Location & Settings

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| POST | `/api/location/update` | Firebase Bearer | Update user location |
| GET/POST | `/api/saved-searches` | Firebase Bearer | Manage saved searches |
| GET/POST | `/api/settings` | Public/Firebase Bearer | Get or update user settings |

### 4.9 Notifications

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| POST | `/api/notifications/tokens` | Firebase Bearer | Register Expo/FCM push token |

### 4.10 KYC (Didit)

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/api/kyc/didit/status` | Firebase Bearer | `?sessionId=` → Firestore doc from `kyc_sessions/{sessionId}` |
| POST | `/api/verify` | Optional Firebase Bearer | `{ url, session_id }` — Creates Didit verification session |

### 4.11 Firebase Config (Client)

| Method | Endpoint | Auth | Response |
|--------|----------|------|----------|
| GET | `/api/firebase-config` | Public | `{ apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId }` |

---

## 5. Client-Side API Wrappers (`mobile/shared/api.ts`)

**Base URL:** `process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm'`

**Auth:** Automatically attaches Firebase ID token (`Authorization: Bearer <token>`) from `auth.currentUser.getIdToken()` on every request.

**Retry logic:** GET requests may retry transient transport failures. POST/PUT/PATCH/DELETE mutations are never blindly replayed; financial mutations require server-side idempotency and reconciliation.

**Error class:** `ApiError` with `code`, `message`, `status` properties.

### API Namespaces

| Namespace | Method | Endpoint | Description |
|-----------|--------|----------|-------------|
| `rideApi.request` | POST | `/api/rides/request` | Book a ride |
| `rideApi.accept` | POST | `/api/rides/accept` | Accept ride (driver) |
| `rideApi.start` | POST | `/api/rides/start` | Start ride |
| `rideApi.arrived` | POST | `/api/rides/arrived` | Driver arrived |
| `rideApi.complete` | POST | `/api/rides/complete` | Complete ride |
| `rideApi.cancel` | POST | `/api/rides/cancel` | Cancel ride |
| `rideApi.fetch` | POST | `/api/rides/fetch` | Fetch ride details |
| `foodApi.createOrder` | POST | `/api/services/food/create` | Create food order |
| `foodApi.fetchOrder` | POST | `/api/services/food/fetch` | Fetch food order |
| `foodApi.vendorReady` | POST | `/api/services/food/vendor-ready` | Vendor ready |
| `foodApi.complete` | POST | `/api/services/food/complete` | Complete food order |
| `foodApi.adminAssign` | POST | `/api/services/food/admin-assign` | Assign agent |
| `parcelApi.create` | POST | `/api/services/parcel/create` | Create parcel |
| `parcelApi.complete` | POST | `/api/services/parcel/complete` | Complete parcel |
| `parcelApi.adminAssign` | POST | `/api/services/parcel/admin-assign` | Assign agent |
| `mavianceApi.getCountries` | GET | `/api/payments/maviance/countries` | Supported countries/operators |
| `mavianceApi.verifySubscriber` | POST | `/api/payments/maviance/verify` | Verify mobile money subscriber |
| `mavianceApi.deposit` | POST | `/api/payments/maviance/deposit` | Cash-in deposit |
| `mavianceApi.withdraw` | POST | `/api/payments/maviance/withdraw` | Cash-out withdrawal (requires PIN) |
| `mavianceApi.status` | GET | `/api/payments/maviance/status?transactionId=` | Check payment status |
| `paymentApi.initiate` | POST | `/api/payments/initiate` | Initiate payment |
| `paymentApi.status` | POST | `/api/payments/status` | Check payment status |
| `servicesApi.create` | POST | `/api/services/create` | Create service mission |
| `servicesApi.complete` | POST | `/api/services/complete` | Complete mission |
| `servicesApi.assign` | POST | `/api/services/assign` | Assign provider |
| `walletApi.getWallet` | GET | `/api/data/wallet` | Get wallet balance |
| `walletApi.getHistory` | GET | `/api/ledger/history` | Transaction history |
| `walletApi.send` | POST | `/api/wallet/send` | Firebase-only P2P transfer with server PIN verification and idempotency |
| `walletApi.convert` | POST | `/api/fx/quote` | FX quote |
| `walletApi.executeConversion` | POST | `/api/fx/execute` | Execute FX conversion |
| `walletApi.getRates` | GET | `/api/fx/rates` | FX rates |
| `busApi.searchTrips` | GET | `/api/public/trips` | Search bus trips |
| `busApi.getTrip` | GET | `/api/public/trips/{tripId}` | Trip details + seat map |
| `busApi.bookTrip` | POST | `/api/bus/book-trip` | Book trip with seats |
| `busApi.getTicket` | GET | `/api/tickets/{bookingId}` | Digital ticket/QR |
| `activityApi.getHistory` | GET | `/api/ledger/history` | Activity/receipt history |
| `activityApi.getReceipt` | GET | `/api/receipt/{transactionId}` | Receipt PDF |
| `authApi.setPin` | POST | `/api/user/security/pin` | Set Safe PIN |
| `authApi.changePin` | POST | `/api/user/security/pin` | Change PIN |
| `authApi.verifyPin` | POST | `/api/user/security/pin` | Verify PIN |
| `authApi.setupBiometric` | POST | `/api/user/security/biometric` | Setup biometric |
| `authApi.verifyBiometric` | POST | `/api/user/security/biometric` | Verify biometric |
| `authApi.getSession` | GET | `/api/auth/session` | Get session |
| `authApi.refreshSession` | POST | `/api/auth/refresh` | Refresh session |
| `authApi.logout` | POST | `/api/auth/logout` | Logout |
| `boxoApi.connect` | POST | `/api/boxo/connect` | Connect Boxo miniapp |
| `boxoApi.createOrder` | POST | `/api/boxo/service-orders` | Create service order |
| `boxoApi.payOrder` | POST | `/api/boxo/service-orders/pay` | Pay for order |
| `boxoApi.getOrder` | GET | `/api/boxo/service-orders/{orderId}` | Get order status |

> **⚠️ Backend Endpoints to Confirm Before Calling from Mobile:**
> - Wallet P2P Send, Deposit (Maviance/Smobilpay), Withdrawal & FX Convert — Do not call legacy `/api/wallet/send`, `/api/fx/execute`, or `/api/payments/initiate` without confirming the exact v2 server route exists.
> - Bus Booking — Align `/api/bus/book-trip` to Firestore-first before relying on it in production.
> - Biometric Security Toggle — Confirm server endpoint before calling `/api/user/security/biometric`.

---

## 6. Direct Firestore Collections (Protected by `firestore.rules`)

| Collection | Client Access | Purpose |
|------------|--------------|---------|
| `users/{uid}` | Own read/write (non-privileged fields) | Customer profile |
| `wallets/{uid}` | Read-only from client; **server writes only** | Wallet balances |
| `wallets/{uid}/balances/{currency}` | Read-only | Currency balances |
| `wallet_ledger/{txId}` | Read own | Transaction history |
| `kyc_sessions/{id}` | Read own | Didit KYC status |
| `giftcard_redemptions/{codeHash}` | Read own | User redemption status |
| `handyman_jobs/{jobId}` | Customer/provider scoped | Handyman jobs |
| `nanny_jobs/{jobId}` | Customer/provider scoped | Nanny jobs |
| `bus_trips/{tripId}` | Read | Live bus trips |
| `bus_tickets/{ticketId}` | Read own | Bus tickets |
| `bus_agencies/{agencyId}` | Read | Bus agencies |
| `hotels/{hotelId}` | Read | Hotel listings |
| `hotel_bookings/{bookingId}` | Read own | Hotel bookings |
| `hotel_reviews/{reviewId}` | Read own | Hotel reviews |
| `travel_deals/{id}` | Public read | Featured travel deals |
| `top_cities/{id}` | Public read | Top cities |
| `notifications/{notifId}` | Read/update/delete own (`uid == auth.uid`) | Notifications |
| `settings/seo_branding` | Public read | SEO branding settings |
| `platform_config/pricing` | Public read | Platform pricing config |

### Mobile App: Firestore Collections (via `mobile/shared/firebase.ts`)

| Collection | Used In | Purpose |
|------------|---------|---------|
| `trips` | `bus/index.tsx` | Live bus trip listings (onSnapshot) |
| `bus` | `bus/ticket/[bookingId].tsx`, `bus/[tripId]/seats.tsx` | Bus ticket/trip docs |
| `system` | `bus/checkout.tsx` | System settings (bus config sub-doc) |
| `hotels` | `hotel/index.tsx`, `hotel/[hotelId].tsx` | Hotel listings (realtime collection) |
| `rooms` | `hotel/[hotelId].tsx` | Hotel rooms (filtered by hotelId) |
| `hotel_bookings` | `hotel/[hotelId].tsx`, `history/index.tsx` | Hotel booking requests |
| `contacts` | `contacts.tsx` | User contacts (CRUD) |
| `users` | `_layout.tsx` | Auth listener |

### Mobile App: Firestore REST API (via `restAuth.ts`)

| Collection | Used In | Purpose |
|------------|---------|---------|
| `users` | `signup/register.tsx`, `login/login.tsx` | User profile upsert |
| `wallets` | `signup/register.tsx` | Wallet doc creation on registration |
| `wallet_directory` | `signup/register.tsx` | Wallet directory lookup |

---

## 7. Other Client-Side Modules

### `mobile/shared/restAuth.ts` — Firebase REST Auth (Legacy Fallback)
- `firebaseRestSignUp(email, password, displayName)` → Firebase Identity Toolkit `signUp`
- `firebaseRestSignIn(email, password)` → `signInWithPassword`
- `firestoreRestUpsertDoc(collectionName, docId, idToken, fields)` → Firestore REST API PATCH
- Session stored in `expo-secure-store` key `eatalyft_rest_auth_session_v1`

### `mobile/shared/kyc.ts` — KYC API Wrappers
- `kycStatus()` → GET `/api/kyc/status`
- `kycStart(tier, callback?)` → POST `/api/kyc/start`
- `kycRetry(tier, callback?)` → POST `/api/kyc/retry`
- `pollKycTerminal(maxTries, intervalMs)` — polls until terminal state

### `mobile/shared/push.ts` — Expo Push Notifications
- `registerForPushNotifications(app)` → POST `/api/notifications/tokens`
- `revokePushToken(token)` → DELETE `/api/notifications/tokens`
- `configureForegroundHandler()`, `requestPushPermission()`, `onNotificationTap(router)`

### `mobile/shared/socket.ts` — Socket.IO Client
- WS URL: `EXPO_PUBLIC_WS_URL || 'https://eatalyft.cm'`
- Path: `/ws`
- Emits `location:update`; registers `{ userId, role }` on connect

### `mobile/shared/security.ts` — PIN/Biometric Client-Side
- PIN hashed client-side (SHA-256), stored in `expo-secure-store`.
- Biometric enabled flag stored in SecureStore.

### `mobile/lib/boxo.ts` — Boxo Mini-App Integration
- GET `${API_BASE_URL}/api/boxo/order-payments/{id}/quote` (Bearer token)
- POST `${API_BASE_URL}/api/boxo/order-payments/{id}/confirm` (Bearer token, `{ status }`)
- POST `${API_BASE_URL}/api/boxo/connect` (Bearer token, `{ app_id }`)

### `mobile/customer/components/ui/apiBase.ts` — Base URL Helper
- `getApiBaseUrl()` → `EXPO_PUBLIC_API_URL || 'https://eatalyft.cm'`

### `mobile/customer/hooks/useSecureAuth.ts` — Secure PIN/Biometric Hook
- 4-digit PIN, max 3 attempts, 30-second lockout.
- Biometric via `expo-local-authentication`.

---

## 8. Mobile Dependencies (`mobile/customer/package.json`)

| Package | Version | Purpose |
|---------|---------|---------|
| expo | ^58.1.2 | Expo framework |
| expo-router | ~58.0.35 | File-based routing |
| react | 19.3.0 | React framework |
| react-native | 0.88.2 | React Native |
| firebase | ^10.12.0 | Firebase JS SDK |
| socket.io-client | ^4.7.5 | WebSocket client |
| zustand | ^4.5.4 | State management |
| @appboxo/expo-boxo-sdk | ^0.15.0 | Boxo mini-apps |
| expo-notifications | ~58.1.11 | Push notifications |
| expo-local-authentication | ~58.0.3 | Biometrics |
| expo-secure-store | ~58.0.4 | Secure key-value storage |
| expo-location | ~58.0.24 | Location services |
| expo-camera | ~58.0.14 | Camera |
| expo-image-picker | ~58.0.10 | Image picker |
| expo-file-system | ~58.0.17 | File system |
| react-native-maps | 1.29.11 | Maps |
| react-native-reanimated | 4.7.1 | Animations |
| @react-native-async-storage/async-storage | 2.2.0 | Async storage |
| query-string | ^7.1.3 | URL query parsing |
| react-native-qrcode-svg | ^6.3.0 | QR codes |

---

## 9. Metro Configuration (`mobile/customer/metro.config.js`)

- Pins `react`, `react-dom`, `react-native`, `react/jsx-runtime` to local `mobile/customer/node_modules` (avoids conflict: root `react@19.2.8` vs local `19.3.0`).
- `watchFolders`: repo root and `../shared`.
- `nodeModulesPaths`: local `node_modules` and root `node_modules`.
- `extraNodeModules` proxy resolves pinned modules from local path first.

---

## 10. Change Log

| Date | Change | Author |
|------|--------|--------|
| 2026-12-20 | Initial document created from mobile API inventory | Kilo |

---

## 11. Maintenance

This document must be updated when:
- New API routes are added/removed under `src/app/api/`.
- Mobile routes change under `mobile/customer/app/`.
- Auth guard patterns change in `@/lib/api-auth`.
- Firestore collections are added/removed.
- Client API wrappers change in `mobile/shared/api.ts`.
- Dependencies in `mobile/customer/package.json` change.


## 8. Current integration notes (2026-12-21)

- Login and registration now mirror the Firebase REST session into Firebase JS SDK Auth so root auth listeners and Firestore listeners can observe the same user. Legacy REST auth remains present for compatibility and still requires consolidation.
- The customer tab's Bus entry redirects to the canonical live bus route. The legacy hardcoded seat-map/demo booking tab is no longer used.
- Bus origin filtering now requests foreground location only inside the Bus flow and reverse-geocodes a suggested city; users can enter the departure city manually.
- The wallet screen reads balance and ledger history from backend endpoints. P2P send now has a Firebase Firestore ledger route with an idempotency key and server PIN check.
- A remaining bus architecture mismatch exists between the `trips` collection used by the customer seat/booking screens and `bus_trips` used by `/api/public/trips`. Booking settlement still requires a separate end-to-end rewrite and verification.
- PostHog mobile event capture is implemented through its ingestion endpoint. Native crash SDK integration and device crash validation are still outstanding.
- EAS project linkage and native Firebase config files must be provisioned by the Expo/Firebase account owner using `BUILD_CONFIG.md`; no project ID or credential is fabricated here.
