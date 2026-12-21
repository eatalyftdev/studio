# EataLyft Customer Mobile App — Build & Implementation Guide

**App:** EataLyft Customer  
**Workspace:** `mobile/customer/`  
**Repository:** `eatalyftdev/studio`  
**Android application ID:** `cm.eatalyft.customer`  
**Firebase project:** `eatalyft-d0038`  
**Primary target:** Android / Google Play  
**Navigation:** Expo Router

> This guide records the implementation visible in the repository at the time of writing. It distinguishes verified code from setup that still requires project-owner credentials or a device/build check. Do not treat a configured screen as proof that a live provider flow is enabled.

## 1. Development prerequisites

- Node.js and npm compatible with the installed Expo SDK 58 toolchain.
- Git and access to the private `eatalyftdev/studio` repository.
- Android Studio + Android SDK for emulator/device development, or an Android phone with Expo Go / the EataLyft development client as required by native dependencies.
- An Expo account with access to the EataLyft EAS project.
- Access to Firebase project `eatalyft-d0038`.
- For native push builds, the Firebase Android app configuration file supplied securely through EAS file-type environment variables.
- For production distribution, authorized Google Play Console access and EAS Android signing credentials.

The repository contains no `AI specs.md` file at its current `main` tree. The relevant maintained references include `mobile/customer/API_SPECS.md`, `mobile/customer/BUILD_CONFIG.md`, `mobile/AUDIT.md`, `ARCHITECTURE.md`, `firestore.rules`, `firestore.indexes.json`, and this guide.

## 2. Install and start the customer app

From the repository root:

```bash
cd mobile/customer
npm ci
npx expo start
```

Useful package scripts currently defined in `mobile/customer/package.json`:

```bash
npm run start
npm run android
npm run ios
npm run build:android
npm run build:ios
npm run build:preview
npm run typecheck
npm run expo:doctor
```

The package exposes `npm run typecheck` (`tsc --noEmit`) and `npm run expo:doctor` for SDK/configuration checks. Run both before an EAS build. The customer package currently declares Expo `^58.1.2`, React Native `0.88.2`, React `19.3.0`, Expo Router `~58.0.35`, TypeScript `~5.8.3`, and Firebase JS SDK `^10.12.0`. Verify the lockfile-resolved versions before dependency changes. Do not upgrade or downgrade Expo-managed packages independently; use `npx expo install` after checking SDK compatibility.

## 3. Android development setup

1. Install Android Studio and a supported Android SDK.
2. Create an emulator or enable USB debugging on a physical device.
3. Run `npm ci` in `mobile/customer/`.
4. Start Metro with `npx expo start`.
5. Use Expo Go only if the required native modules are supported by the installed Expo Go client. This app includes native dependencies such as Boxo, maps, notifications, camera and local authentication; use an EAS development build when Expo Go does not include the required native module.
6. Verify the resolved Expo configuration with `npx expo config --type public`.

Android package identity is configured as `cm.eatalyft.customer` in `app.json`. Do not change it without an approved store migration plan.

## 4. Environment configuration

Copy `.env.example` to a local `.env` file in `mobile/customer/` and populate it with authorized values. Never commit the real file.

### Mobile API and Firebase client configuration

- `EXPO_PUBLIC_API_URL`: Next.js API origin (example currently points to `https://eatalyft.cm`).
- `EXPO_PUBLIC_WS_URL`: WebSocket origin.
- `EXPO_PUBLIC_FIREBASE_API_KEY`
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID`: must resolve to `eatalyft-d0038`.
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_FIREBASE_APP_ID`
- `EXPO_PUBLIC_FIREBASE_DATABASE_URL` when Realtime Database is used.
- `EXPO_PUBLIC_POSTHOG_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` for approved product analytics.
- `EXPO_PUBLIC_SENTRY_DSN` when the mobile Sentry project is configured.
- `EXPO_PUBLIC_EATALYFT_ENVIRONMENT` for environment-aware client configuration.

All `EXPO_PUBLIC_*` values are embedded in the client bundle and must never contain server secrets, service-account keys, private keys, payment credentials or privileged API tokens.

### Native Firebase files

`app.config.js` reads `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` as file paths. EAS should provide these as file-type environment variables. The files are intentionally not committed. Verify that the Android Firebase app registered in project `eatalyft-d0038` uses package ID `cm.eatalyft.customer`.

The EAS project ID and owner are not hard-coded in the checked-in app configuration. Set `EXPO_PUBLIC_EAS_PROJECT_ID` / `EAS_PROJECT_ID` and `EXPO_OWNER` only after confirming the real EataLyft Expo project.

## 5. Project structure

- `app/`: Expo Router routes and layouts.
- `app/(auth)/`: welcome, login, registration, onboarding and biometric routes.
- `app/(tabs)/`: home, wallet, activity and profile tabs; Bus and Services are routed from their dedicated feature paths.
- `app/bus/`: trip search, seat selection, checkout and ticket detail.
- `app/wallet/`: P2P transfer and FX conversion screens.
- `app/services/`, `app/giftcards/`, `app/boxo/`: service discovery, gift-card and Boxo mini-app routes.
- `components/`: reusable navigation and UI components.
- `theme/`: Stitch-aligned tokens and theme provider.
- `../shared/`: shared Firebase, API, auth state, notifications, analytics and service helpers.

The checked-in Stitch source and previews are under `design/stitch_fintech_super_app_ui/` and `mobile/eatalyft-design-pack/`. The supplied Stitch archive uses the Coastal Teal palette: `#005C55` / `#0F766E`, light surface `#F7FAF8`, dark surface `#101414`, Red Hat Display, Radio Canada Big and Red Hat Mono. The app's `theme/tokens.ts` already contains corresponding tokens.

## 6. Firebase configuration and authentication

The mobile Firebase client is initialized in `mobile/shared/firebase.ts`. It exports Firebase Auth, Firestore, Realtime Database (when configured) and Storage (when configured). The client uses React Native persistence backed by AsyncStorage.

The root Expo Router layout subscribes to the canonical auth store and redirects unauthenticated users to `/(auth)/login`. Authenticated users are redirected away from the auth group. These route guards improve navigation but do not replace server-side authorization or Firestore rules.

The current email/password login screen performs the existing REST sign-in and mirrors the authenticated identity into the Firebase JS SDK. It checks that both identities resolve to the same UID. Authenticated API requests use a Firebase ID token in the `Authorization: Bearer` header through `mobile/shared/api.ts`.

Do not introduce a second authentication authority or bypass the current session flow. Inspect `mobile/customer/API_SPECS.md` before changing endpoint contracts.

## 7. Firestore collection usage

Verified collection usage includes:

| Collection | Customer app usage | Write authority |
|---|---|---|
| `trips/{tripId}` | Search/list trips and live-read trip/seat state | Client read; server/admin controlled writes |
| `bus/{ticketId}` | Read the customer's ticket and QR details | Server-only writes |
| `users/{uid}` | Customer profile and subcollections | Owner-limited safe profile updates; privileged fields server-side |
| `wallets/{uid}` | Customer wallet summary | Client read; balance mutations server-only |
| `wallet_ledger/{txId}` | Customer transaction history | Server-only writes |
| `agency_wallets/{agencyId}` | Agency financial ownership; not a customer wallet | Server-only writes; agency owner/staff read policy |
| `notifications/{id}` and `users/{uid}/notifications/{id}` | Notification display according to the existing notification implementation | Existing scoped rules; verify exact path per feature |

The current rules permit public reads of `trips` and `agencies`, and signed-in owner/agency/admin-scoped reads of `bus` tickets. Ticket and wallet writes are not client-authorized. Preserve these restrictions. Do not weaken rules to make a subscription succeed.

The customer and agency workflows must use the same `trips/{tripId}` records. Do not introduce a parallel customer trip collection.

## 8. Bus booking architecture

### Customer journey

1. Search `trips/{tripId}` using origin, destination and travel date.
2. Open a trip and live-read the same trip document for current `bookedSeats` and `pendingSeats`.
3. Select up to five seats in the current customer UI.
4. Enter passenger name, phone and Safe PIN.
5. Submit to `POST /api/bus/book-trip`.
6. The backend authenticates the Firebase user, validates Safe PIN and profile status, reads the authoritative trip fare, checks seat availability in a Firestore transaction and creates ticket records in `bus/{ticketId}`.
7. The backend applies the fixed 200 XAF per-seat platform fee and invokes the wallet settlement service for wallet-funded bookings.
8. The customer opens the ticket route and reads the canonical ticket record from `bus/{ticketId}`.

### Pricing and settlement

The mobile checkout is a display estimate only. The backend must calculate the payable amount from the current trip record. The confirmed rule is:

- Agency receives 100% of base fare.
- EataLyft platform receives 200 XAF per seat.
- Passenger total = base fare + (200 XAF × seat count).
- Bus commission remains 0% and inactive by default.

Do not pass a client-calculated fee as an authoritative amount. Do not write wallet balances, agency wallet balances or ledger records from the app.

### Seat holds and payment state

The booking API currently writes a pending hold with a five-minute `holdExpiresAt`. The scheduled `/api/cron/bus-seat-hold-expiry` endpoint releases expired pending seats transactionally, with checks intended to prevent an expiry racing a successful payment. The GitHub Actions workflow `.github/workflows/bus-seat-hold-expiry.yml` is part of the current scheduler path. Do not disable it without verifying a replacement scheduler in production.

The current mobile checkout enables EataPay Wallet. MTN and Orange Mobile Money choices are visibly disabled because the booking API currently returns `501 MOBILE_MONEY_CHECKOUT_NOT_CONFIGURED` for `momopay`. Do not enable these options until an approved provider flow is implemented and verified.

**Outstanding integrity item:** the inspected `POST /api/bus/book-trip` request does not currently accept a client idempotency key. The API creates ticket document IDs inside the booking transaction. A client-side disabled button prevents rapid repeated taps but is not sufficient for network-retry idempotency. A server-side idempotency contract and reconciliation path should be completed before treating duplicate-request protection as fully accepted.

## 9. Wallet and payment architecture

The app uses the shared API client for wallet operations. The client attaches the current Firebase ID token and does not automatically retry non-GET requests, because a transport failure may occur after the server commits a financial mutation.

Wallet balance and ledger writes must remain server-authoritative. The customer app must not mutate `wallets/{uid}`, `agency_wallets/{agencyId}`, `wallet_ledger` or payment records directly. For any payment screen, inspect the matching API implementation and its idempotency/reconciliation behaviour before exposing a live payment action.

## 10. eSIM, gift cards and games

The home and Services screens discover Boxo services using the existing `mobile/shared/boxo.ts` integration and launch configured mini-apps. Keep Boxo credentials and settlement logic server-side; only public client identifiers may be embedded in the app. If a Boxo service is not returned by the live service discovery endpoint, the UI must explain that the service is not configured rather than fabricate an order or success state.

## 11. Notifications

The root layout configures foreground notification handling, notification tap routing and contextual push permission prompts. Push registration uses the existing shared push module and API. Native FCM delivery requires the correct Firebase Android app and native configuration to be supplied through EAS. Test notification receipt and deep-link navigation on an installed Android build; Metro/Expo Go is not proof of production FCM readiness.

## 12. Deep links

The app scheme is `eatalyft`. The root layout currently listens for the `eatalyft://signup` link and routes into the signup phone step after resetting the client signup state. Verify every added deep link against server-owned authorization and booking state; never trust route parameters as proof of payment or ticket validity.

## 13. EAS build instructions

From `mobile/customer/`:

```bash
npx eas-cli login
npx eas-cli project:info
npx expo config --type public
npx eas-cli build --platform android --profile development
npx eas-cli build --platform android --profile preview
```

Current `eas.json` profiles:
- `development`: internal distribution, development client, APK.
- `preview`: internal distribution, APK.
- `production`: Android App Bundle, auto-increment enabled.

The EAS project must be linked to the actual EataLyft Expo account before a remote build. Do not invent a project ID or signing configuration.

## 14. Android release instructions

1. Confirm the exact source commit and reviewed PR merged into `main`.
2. Confirm the EAS project, Android package ID, Firebase native app and environment variables.
3. Run type checking, linting and tests using scripts that actually exist in the app/root package. Do not infer script availability from another workspace.
4. Produce an Android preview APK using the `preview` profile.
5. Install the APK on a physical Android device and test login, session restoration, trip search, seat selection, wallet booking, ticket QR, notification links and offline/error states.
6. Verify the actual booking and ledger records in staging, including agency/platform allocation and seat release behaviour.
7. Obtain owner approval before a production App Bundle or Google Play rollout.
8. Keep signing credentials in EAS; never commit them.

## 15. iOS build preparation

The iOS bundle identifier is also `cm.eatalyft.customer`. The app configuration contains camera, photo library, location and Face ID usage descriptions. Supply the iOS Firebase plist as an EAS file variable, verify Apple signing credentials, and test iOS-specific permission prompts, safe areas, biometric behaviour, notification delivery and deep links before App Store release. iOS is not the immediate release target.

## 16. Troubleshooting

- **Firebase configuration error:** verify all public Firebase variables and confirm the project ID is `eatalyft-d0038`.
- **Android FCM not received:** verify the Android Firebase app package ID and EAS file variable `GOOGLE_SERVICES_JSON`; test on an installed native build.
- **Expo native module missing:** build a development client; do not assume Expo Go includes Boxo, maps, camera, notification or biometric native modules.
- **Firestore permission denied:** inspect the exact collection path and `firestore.rules`; do not loosen rules as a workaround.
- **Trip unavailable or stale:** verify the same `trips/{tripId}` record and its status/seat arrays; backend transaction remains authoritative.
- **Bus wallet booking rejected:** verify Safe PIN state, customer profile status, wallet funds and server settlement response. Do not mark the ticket paid from the client.
- **Mobile Money unavailable:** this is expected until the backend no longer returns `501 MOBILE_MONEY_CHECKOUT_NOT_CONFIGURED`.
- **EAS project not linked:** complete `eas init` with the authorized EataLyft Expo account and store the real project ID in the appropriate environment.

## 17. QA checklist

- [ ] Registration and login resolve to the same Firebase UID across REST and Firebase SDK.
- [ ] Session restoration and logout work.
- [ ] Protected routes redirect unauthenticated users.
- [ ] Trip search reads shared `trips/{tripId}` records.
- [ ] Agency-created trip appears in customer search.
- [ ] Seat state updates from the shared trip record.
- [ ] Booking API rejects already-booked and pending seats.
- [ ] Backend applies 200 XAF per seat, independently of client display values.
- [ ] Wallet settlement is verified against the authoritative ledger.
- [ ] Ticket reads the canonical `bus/{ticketId}` record.
- [ ] QR payload is validated by the authorized station endpoint.
- [ ] Five-minute hold expiry is exercised in staging, including a payment/expiry race.
- [ ] Repeated request / uncertain response is reconciled without duplicate charges or tickets.
- [ ] Mobile Money remains disabled until the provider flow is verified.
- [ ] Wallet history and notification permissions handle empty, loading, error and offline states.
- [ ] Android preview APK is installed and tested on a physical device.
- [ ] No secrets or native Firebase credential files are committed.
