# NOTIFICATIONS.md — Verified platform facts + EataLyft design decisions

Verified 2026-09-21 against official docs (links inline). This file is the
constraints ledger — every phase below must honour it.

## 1. Web Push (RFC 8030 + RFC 8292 + W3C Push API) — CONFIRMED

- Protocol: app server `POST`s to the push-service **endpoint** from the
  `PushSubscription`; payload encrypted (Message Encryption for Web Push).
  Source: RFC 8030 (Generic Event Delivery Using HTTP Push).
- Auth: VAPID (RFC 8292) — ES256 JWT (`aud` = push-service origin, `exp` ≤ 24h)
  in `Authorization: vapid t=…, k=…`. Service **rejects with 403** on bad
  signature/claims. Contact (`sub`: `mailto:`) is self-asserted, not verified.
- Delivery: push messages go to the **Service Worker**; the worker is **started
  as needed** even when the site is closed (W3C Push API §delivery).
- Browser rule: most browsers **require a visible notification per push**
  (Chrome enforced; `notificationclick` must route/focus). Silent badge-only
  updates are not portable — always `showNotification`.
- `web-push` npm lib implements all of the above (VAPID sign + encrypt + POST).

## 2. iOS web push — CONFIRMED (Apple Developer docs + WebKit blog)

- Works **only for Home-Screen-installed web apps on iOS/iPadOS 16.4+**.
  A normal Safari tab **cannot** subscribe — no prompt will appear.
- Permission request must follow **direct user interaction** (tap a subscribe
  button). Managed per-app in iOS Settings → Notifications, like native.
- Manifest with `display: standalone` (or fullscreen/minimal-ui) required
  pre-iOS 26, else install/push misbehaves; icon + name come from the manifest.
- Cross-browser: Chrome/Edge/Firefox on iOS share WebKit — same install rule.
- Badge: Badging API (`navigator.setAppBadge`) works on installed apps, but
  **only after notification permission is granted**.
- **No install banner on iOS** — we must guide Share → Add to Home Screen.
- Safari 18.4 added Declarative Web Push; still no Critical Alerts for web.
- Apple Developer Program membership is **not** required for web push.

## 3. Firebase Cloud Messaging (web + Android) — CONFIRMED

- Web: `firebase/messaging` `getToken(messaging, { vapidKey })` — already wired
  in `src/lib/firebase/fcm.ts`. Needs the page served over HTTPS + SW registered.
- Android native: `google-services.json` + FCM v1 service-account credential.
  FCM SDK ≥23.0.6 auto-merges `POST_NOTIFICATIONS` into the manifest (SO answer
  re: Android 13) — **runtime request still required**.
- Token invalidation: catch `messaging/registration-token-not-registered` on
  send → delete token row (prune path).

## 4. Expo push (APNs/FCM via EAS) — CONFIRMED (Expo SDK docs, v54–v58)

- `expo-notifications`: `getExpoPushTokenAsync({ projectId })` (EAS projectId
  required) or native `getDevicePushTokenAsync()` for direct FCM/APNs use.
  The library is **push-service agnostic** — we can send via Expo Push Service
  or direct FCMv1/APNs with native tokens.
- iOS: APNs entitlement auto-handled (`development`, Xcode flips to
  `production` on archive); credentials via `eas credentials`. Interruption
  levels: `passive` / `active` / `timeSensitive` — **no Critical without the
  entitlement** (we do not request it).
- Android: channels **mandatory since API 26**; unassigned notifications fall
  into a `Miscellaneous` fallback channel. Icon/color are **build-time**
  (config plugin → rebuild). Custom sounds: bundled base filename only.
- Foreground: must set a `NotificationHandler` or nothing displays in-app.
- **Physical devices only** — simulators/emulators cannot receive remote push
  (Android emulator with Play Services can, iOS Simulator cannot at all).
- SDK 53+: remote push needs a **dev build** (not Expo Go). Our apps target
  SDK 51 → the planned SDK bump (MOBILE-AUDIT §5) is a push prerequisite.

## 5. Android 13+ permission — CONFIRMED (Android Developers)

- `POST_NOTIFICATIONS` runtime permission (API 33+). Request **in context**
  (after pre-prompt), not on launch. Pre-granted on OS upgrade unless the user
  had denied notifications on Android ≤12L (denial persists).
- Foreground-service notifications are exempt from the permission but still
  require a posted notification.

## 6. Supabase Realtime — CONFIRMED (Supabase docs, protocol v2)

- Transports: `broadcast` (ephemeral fan-out), `presence`, `postgres_changes`
  (CDC: INSERT/UPDATE/DELETE per schema/table + `filter`, ≤100 `in()` values).
- **Private channels**: RLS on `realtime.messages` (`select` to receive).
  Needs `config: { private: true }` client-side; public/anonymous access
  disabled in Realtime settings for our use.
- Server→client without a DB write: `realtime.send()` (a trigger calls it;
  errors are swallowed by design). For our Firestore-authoritative world this
  means: **server fans out via Supabase broadcast directly** (service-role),
  not via Postgres triggers.
- Limits: ≤2 replication slots; `postgres_changes` needs a publication.

## 7. EataLyft decisions (locked)

| # | Decision | Rationale |
|---|---|---|
| D1 | Firestore stays the notification store (`notifications`, prefs, tokens, templates, deliveries, sounds). Supabase gets a **mirror** (`notifications_mirror`) for analytics only. | ARCHITECTURE §3: Firestore authoritative, Supabase mirror. |
| D2 | One server entry point: `notifyEvent()` in `src/lib/notify/` extends the existing `notifyUser()` in `src/lib/notifications.ts` (do not fork). | Reuse, don't duplicate. |
| D3 | In-app realtime transport = existing WS (`server/websocket.js` + `redis.pubsub.notifications`) with Supabase **broadcast** as second path for PWA tabs; polling fallback (15s) when both drop. | Zero new infra; matches `src/lib/sync-engine.ts` SW-sync pattern. |
| D4 | Web Push via `web-push` lib + VAPID keys in vault/env; FCM web via existing `getFCMToken()`; Expo via Expo Push Service with **native-token fallback** for direct FCMv1/APNs. | One routing matrix, three senders. |
| D5 | iOS PWA push is **install-gated** — PromptManager explains this; never asks for notification permission in a Safari tab on iOS. | D2 constraint from §2. |
| D6 | Dispatch urgent sound loop is **user-gated** (autoplay policy): one-time gesture → persisted → loop ≤ configurable max → escalate. | Browsers block AudioContext before gesture, no exception. |
| D7 | Quiet hours + per-category/channel prefs enforced **server-side** (client toggles are UI only). Urgent dispatch bypasses DND only with explicit user opt-in. | Spec §2 controls. |
| D8 | Deleted/suspended users receive nothing: fan-out filters `status` at send time; logout/deletion revokes tokens. | Store + privacy requirement. |
| D9 | Deep links: PWA `/orders/[id]`-style routes; Expo `eatalyft://…`; web-push `notificationclick` focuses or opens. One `deep_link` field, resolved per platform. | Spec §1. |
| D10 | EN/FR templates server-rendered at send (locale from user profile, fallback EN). No client-side translation of push bodies. | Bodies must render with app closed. |

## 8. New env keys (also added to ENV-REGISTRY.md §15 in Phase 6)

`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (mailto),
`EXPO_ACCESS_TOKEN` (Expo Push Service), `FCM_V1_SERVICE_ACCOUNT`
(one-line JSON, server only), `APNS_KEY_ID`, `APNS_TEAM_ID`,
`APNS_PRIVATE_KEY` (direct-APNs fallback; Expo-managed by default),
`NOTIFY_DEFAULT_LOCALE`.
