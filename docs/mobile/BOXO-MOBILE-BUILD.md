# EataLyft Mobile App — Boxo Miniapp Host Build (React Native / Expo)

**Status:** BUILD DOC — implements Part G of the Boxo master prompt. Verified
facts are marked; anything marked **verify** must be checked against the
`@appboxo/react-native-sdk` README, TypeScript types, and docs.boxo.io before
reliance.

> Source of truth for Boxo: docs.boxo.io. Where this doc and the docs differ,
> the docs win.

---

## 1. What we are building

EataLyft's React Native customer app (`mobile/customer/`) becomes a Boxo
**host app**: Boxo's native SDK opens third-party miniapps (Games, eSIM, Bill
Payments, Hotels, Gift Cards) inside our app. Our app and server provide
(1) single sign-on (Boxo Connect), (2) payment through **our** payment system
(Boxo Payments → EataLyft PaymentSheet), (3) deep links, (4) language and
theme.

```
Eatalyft RN app  <->  Boxo native SDK  <->  Boxo Platform  <->  Miniapp backend
        |                                         |
        +--- Eatalyft server (Connect, Create/Get Order Payment, callbacks, webhooks) ---+
```

---

## 2. Verified state (already in tree)

| Item | Value | Source |
|---|---|---|
| Expo SDK | `~52.0.49` | `mobile/customer/package.json` |
| React Native | `0.76.9` | `mobile/customer/package.json` |
| New Architecture | `false` | `mobile/customer/app.json` |
| Boxo Expo SDK | `^0.15.0` | `mobile/customer/package.json` |
| Boxo plugin | registered in `app.json` | `mobile/customer/app.json` |
| `newArchEnabled` | `false` | `mobile/customer/app.json` |
| Android compile/target SDK | `35` | `mobile/customer/app.json` |
| Metro watchFolders | `../shared` | `mobile/customer/metro.config.js` |
| Android export | succeeds (2043 modules) | verified `npx expo export --platform android` |
| Boxo bundled in export | `openBoxoServices`, `Boxo.openMiniapp` | verified |

**Native prebuild/build is BLOCKED locally** — no `google-services.json`
(gitignored) and no Android SDK (`ANDROID_HOME`/`ANDROID_SDK_ROOT` empty).
Java 21 is available. EAS build is the path for production.

---

## 3. What the owner must prepare

- Boxo dashboard account, `client_id` for **sandbox** and **production**,
  host app registered with iOS bundle id (`cm.eatalyft.customer`) and Android
  package name (`cm.eatalyft.customer`).
- Boxo Connect enabled (Direct or OAuth mode) and Boxo Payments enabled;
  server endpoint URLs entered in the dashboard; request-signing keys
  exchanged.
- Showroom miniapps chosen with their App IDs (`docs/boxo/SHOWROOM-SELECTION.md`).
- Apple Developer and Google Play accounts, push credentials (APNs, FCM),
  EAS account for builds.
- `google-services.json` (Android) and `GoogleService-Info.plist` (iOS) —
  gitignored, added at build time.

---

## 4. Tooling and versions (verify)

- Package: `@appboxo/react-native-sdk` — **pin the exact version**, commit the
  lockfile, verify the publisher scope on npm and read the package contents
  and install scripts before installing.
- **Verify:** supported React Native versions, New Architecture status,
  iOS minimum, Android `minSdkVersion`, Hermes compatibility, SDK size impact
  (Boxo quotes ~0.7 MB Android / ~1.7 MB iOS for native SDKs).
- **Expo:** the SDK is a native module — does **not** run in Expo Go. Use an
  EAS **development build** (`expo-dev-client`), `npx expo prebuild`, and an
  Expo config plugin if Boxo provides one.

---

## 5. Installation checklist

1. Install the pinned package; run `pod install` (iOS) and Gradle sync
   (Android); add any Maven repository or Podspec lines the README requires
   (**verify**).
2. Native permissions that miniapps may request (camera for QR scanning,
   notifications, location): declare only what the chosen miniapps need.
3. Environment variables per build variant: sandbox flag and `client_id` for
   development/preview, production values for production builds. **Never**
   place `hostapp_secret_key` or signing private keys in the app.
4. Commit the lockfile; add a `docs/mobile` README for the team.

---

## 6. Initialization and opening a miniapp

```ts
import Boxo from '@appboxo/react-native-sdk';

// once, after the user is signed in
Boxo.setConfig(BOXO_CLIENT_ID, __DEV__ /* sandbox */);   // verify signature

// open a miniapp by its Showroom App ID (from OUR server-side registry)
Boxo.openMiniapp(appId, { /* optional data sent to the miniapp */ });
```

- The allowed miniapp list comes from `GET /api/boxo/miniapps` (our registry:
  status, country, minimum app version, kill switch). The app never opens an
  App ID the server did not allow.
- Use brand theme (red `#DC2626`, ink `#0A0A0A`) and the user's language
  (EN/FR).

---

## 7. Authentication (Boxo Connect)

```ts
const unsubscribe = Boxo.lifecycleHooksListener({
  onAuth: async (appId: string) => {
    // Direct mode: our server posts the user to Boxo and returns the token pair
    const { token, refresh_token } = await api.post('/api/boxo/connect', {
      appId,
    }); // authenticated with OUR session
    Boxo.setAuthTokens({ token, refresh_token });
    // OAuth mode: const { authCode } = await api.post('/api/boxo/auth-code', { appId });
    //              Boxo.setAuthCode(appId, authCode);
  },
  onError: (appId: string, error: unknown) => reportError(appId, error),
});
```

- The user sees Boxo's consent screen before data is shared. Send only the
  fields the miniapp needs (opaque `reference`, verified email or phone,
  names). No balances or sensitive attributes.
- Store nothing sensitive in app storage beyond what the SDK manages; keep our
  own tokens in Keychain/Keystore (SecureStore).
- **Logout and account deletion must call `Boxo.logout()`** so miniapp web
  storage is cleared.

**Server endpoint:** `POST /api/boxo/connect` (implemented, `src/app/api/boxo/connect/route.ts`)
returns `{ token, expires_in }` and records consent in `boxo_consents`.

---

## 8. Payments through our system (Boxo Payments)

Flow (verify against docs): the miniapp's order → Boxo asks **our server** to
create an order payment → our server returns an `order_payment_id` → the
miniapp calls the JS SDK `pay` → Boxo's native SDK delivers a payment event
to the host app → we show our PaymentSheet confirmation → process the payment
→ send the result back to the miniapp → our server sends the callback to
Boxo.

1. Register the SDK's payment event listener (**verify** the React Native
   event names in the package types).
2. On a payment event (order payment id, miniapp order id, amount, currency):
   fetch the **order summary from our server** (`GET /api/boxo/service-orders/[id]`),
   open the React Native `PaymentSheet` (wallet, MTN MoMo, Orange Money,
   card), wait for our server-verified status.
3. Send the final status back with the SDK's payment-result call
   (`paid`, `failed`, `cancelled`, or `in_process`). Pending payments resume
   when the app returns; the miniapp's order expires if no final status
   arrives (eSIM: 15 minutes).
4. Idempotency: the same order payment id never creates a second charge.
5. All real status changes come from **our** payment provider webhooks,
   verified server-side.

**Server endpoints:**
- `POST /api/boxo/service-orders` — create a ServiceOrder
- `POST /api/boxo/service-orders/[id]/pay` — initiate payment via PaymentSheet
- `POST /api/boxo/order-payments` — Boxo create-order-payment (platform → host)
- `GET|POST /api/boxo/order-payments/status` — Boxo get-order-payment-status

---

## 9. Deep links and universal links

Implement `eatalyft://m/{appId}/{path}` and
`https://eatalyft.cm/m/{appId}/{path}`:

- Host the Apple App Site Association file and Android asset links file.
- Validate the App ID against the server registry.
- If the user is not signed in, sign in first, then continue to the miniapp.
- Never open arbitrary URLs from a link.

---

## 10. Language, theme, events

- Pass the user's language (EN/FR) when opening a miniapp.
- Use brand colors (red `#DC2626`, ink `#0A0A0A`).
- Forward only allowlisted custom events for analytics (no personal data).

---

## 11. Errors and offline

- Friendly bilingual (EN/FR) states when the miniapp fails to load, the
  network drops, Connect fails, or the miniapp is disabled by the kill switch.
- Never show raw errors.
- Lazy-load the Boxo module only when a miniapp is opened.

---

## 12. Testing

- Use Boxo **sandbox** mode and sandbox miniapps (ask Boxo for test IDs —
  **never** real payments in tests).
- Scenarios: first-time consent, repeat login, payment success/failure/cancel,
  kill app during payment, background during mobile-money approval, logout then
  login as another user (no data from previous user), language switch, dark
  mode, airplane mode, deep link while signed out, miniapp disabled remotely,
  app update with higher minimum version.
- Device matrix: Android 8→latest on low/mid/high devices; iPhone iOS 15+;
  small/large screens; tablets.
- Automate launch/login/payment-sheet flows against a mock miniapp (Detox or
  Maestro).

---

## 13. Build and release

- EAS profiles: `development` (dev client, sandbox), `preview` (internal
  testers, sandbox), `production` (store).
- Version and build numbers; signing credentials managed by EAS; environment
  variables per profile; crash reporting with sourcemaps.
- **Local native build is blocked** (no `google-services.json`, no Android
  SDK). Use EAS cloud builds.

### Store review checklist (verify with legal; see docs.boxo.io store guidance)

- Apple guideline 4.7 (mini apps): compliance with all guidelines, index of
  available software with age ratings, way to report objectionable content; do
  not expose native APIs to miniapps without permission.
- Google Play: digital goods vs services consumed outside the app (eSIM, gift
  cards, game items need a policy decision before submission); Data Safety
  form; privacy policy and terms updated to mention miniapps and Boxo Connect
  data sharing; age rating; account deletion (must call `Boxo.logout()`).
- Rollout: internal track → staged rollout, server-side kill switch ready.

---

## 14. Open questions for Boxo

Web/PWA host support, XAF support and settlement currency, merchant of record
and refunds, revenue share, eSIM provider terms, data protection agreement,
sandbox access, Boxo egress IPs and public key, Expo/EAS support for the RN
SDK, store guidance for apps that host miniapps. See
`docs/boxo/SHOWROOM-SELECTION.md` §3.

---

## 15. Definition of done

A signed-in user can open each enabled miniapp, is logged in automatically
after consent, pays through our `PaymentSheet`, sees the order in Activity
with a status timeline, receives the matching EN/FR email and push, and a
logout clears everything. Sandbox tests pass on the device matrix, the build
passes on EAS, and the store checklist is reviewed with legal.
