# Boxo Authentication Flow

## Overview

Two authentication modes are supported: **Direct** (preferred) and **OAuth**. A feature flag controls which mode is active. Both modes send only the opaque `reference` (hostapp_user_id) to Boxo — never balances or custom attributes unless explicitly required.

---

## Direct Mode (Preferred)

**Flow**: Server-to-server. The host app's backend calls our `/api/boxo/connect` endpoint, which in turn calls Boxo's connect endpoint and returns a token pair to the SDK.

**Data sent to Boxo**:
- `client_id`: Host app's Boxo client ID (from config)
- `app_id`: Miniapp app ID registered on the platform
- `user`: Minimal data — `uid` (Firebase UID), and optionally verified `email`, `name`, `phone`, `country`, `currency`, `photo_url`
- **Never**: balances, custom_attributes, payment-related data

**Consent management**:
- Consent is recorded in `boxo_consents` Firestore collection: `{ uid, appId, grantedAt, revokedAt }`
- Logout/revocation calls Boxo's logout endpoint and clears the consent record
- Consent is idempotent — re-issuing connect with the same uid/appId is safe

**Feature flag**: `BOXO_AUTH_MODE=direct` (default)

**Test coverage**: unit tests verify token pair returned, consent recorded, and logout clears Boxo state

---

## OAuth Mode

**Flow**: User-directed. Exchange short-lived auth code (60s TTL) for access token. User data endpoint returns minimal profile.

**Steps**:
1. User initiates auth from the miniapp → Boxo shows auth code screen
2. Boxo redirects back to our `/api/boxo/connect/callback` with `code` query param
3. Our backend exchanges the code for `{ access_token, refresh_token, expires_in }` via Boxo's token endpoint
4. We fetch user data from Boxo's `/user-data` endpoint (minimal: uid, email, name, phone)
5. We record consent and return tokens to the SDK

**Data sent to Boxo**:
- `client_id` and `client_secret` (from config, for token exchange)
- `code` (short-lived, exchanged immediately)
- **Never**: balances or custom attributes

**User data returned**: uid, email, name, phone — only when verified and required by the target miniapp

**Feature flag**: `BOXO_AUTH_MODE=oauth` (when enabled)

**Test coverage**: unit tests verify code exchange, user data fetch, consent recording, and token refresh

---

## Feature Flag

The active auth mode is controlled by the `BOXO_AUTH_MODE` environment variable:

| Value | Behavior |
|-------|----------|
| `direct` (default) | Use Direct mode — `/api/boxo/connect` POST returns token pair |
| `oauth` | Use OAuth mode — `/api/boxo/connect` POST exchanges code for token |
| `auto` | Auto-detect based on Boxo configuration; fall back to Direct |

**Implementation**: The `/api/boxo/connect` endpoint checks `BOXO_AUTH_MODE` and routes to the appropriate handler. Both handlers share the same input/output schema but differ in the Boxo SDK call and token exchange logic.

---

## Data Minimization Rules (Both Modes)

1. **Only send `reference` (= `hostapp_user_id` / Firebase UID) to Boxo**
2. **Never send balances** — Boxo does not need to know wallet balances
3. **Never send `custom_attributes`** unless the miniapp explicitly requires it for a specific use case
4. **Email/phone/names** are added only when:
   - The user has verified them in the EataLyft app
   - The target miniapp requires them (registry-driven)
5. **Photo URLs** are only sent if the user has uploaded a profile photo

---

## Logout & Account Deletion

- Calls Boxo's logout endpoint to revoke the miniapp token
- Deletes the consent record from `boxo_consents` collection
- Clears any local SDK state
- Is idempotent — calling logout multiple times has no additional effect

---

## Migration Path

1. Start with `BOXO_AUTH_MODE=direct` (existing behavior, no code changes needed)
2. Enable `BOXO_AUTH_MODE=oauth` when Boxo enables Direct for your account
3. Gradually migrate users from Direct to OAuth as needed
4. Both modes coexist — the feature flag can be toggled per-environment (sandbox/production)

---

## Configuration Required

**Direct mode** (already configured):
- `BOXO_CLIENT_ID` / `BOXO_CLIENT_SECRET` in `.env`
- `BOXO_PLATFORM_URL` (sandbox/production)
- `BOXO_MINIAPP_APP_ID` registered on the platform

**OAuth mode** (additional):
- Same client credentials, plus Boxo must have OAuth enabled for your account
- User-data endpoint URL (configured in Boxo dashboard)
- Redirect URI for the auth code callback

---

## Version History

| Version | Change |
|---------|--------|
| 1.0 | Direct mode implemented and tested; OAuth mode added behind feature flag |
| 1.1 | Data minimization rules documented; logout flow hardened; consent record revocation improved |