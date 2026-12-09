# Boxo Direct Connect Authentication

## Supported mode

EataLyft uses **Boxo Connect Direct** for the host-app to miniapp identity handoff. The OAuth flow is not enabled in this integration and must not be presented as implemented.

Official contract: HTTPS POST `/api/v1/connect/` on the Boxo platform. The request contains the host `client_id`, registered `app_id`, and the minimum verified user profile. The reference schema names the profile field `user_data`, while one published example uses `user`; EataLyft defaults to `user_data` and exposes `BOXO_CONNECT_USER_FIELD` so the exact Boxo sandbox-confirmed variant can be selected. Success returns a miniapp-scoped `token` and `refresh_token`.

## End-to-end flow

1. The signed-in customer opens a registered Boxo miniapp in the EataLyft customer app.
2. The Boxo SDK displays its consent screen.
3. On the SDK's Direct Connect `onAuth` lifecycle event, the Expo host app obtains a fresh Firebase ID token.
4. The host app calls `POST /api/boxo/connect` with `{ app_id }`.
5. EataLyft verifies the Firebase identity and reads the active profile from MariaDB. The client cannot choose another user's reference or profile fields.
6. EataLyft sends the Boxo request:
   - `client_id`: server-side Boxo host-app client ID.
   - `app_id`: exact Showroom app ID from `BOXO_MINIAPP_APP_IDS`.
   - `user_data.reference`: EataLyft's stable user reference.
   - `user_data.email` and/or `user_data.phone`: only if verified.
   - `user_data.first_name` / `last_name`: only from the verified MariaDB profile.
7. EataLyft validates the returned `token` and `refresh_token`, records the consent audit in MariaDB, and returns the token pair with `Cache-Control: no-store`.
8. The Expo SDK receives the pair through `Boxo.setAuthTokens({ token, refresh_token })`.

Firebase ID tokens, wallet balances, financial data and secrets are never passed to the miniapp.

## Consent

- Boxo is the authoritative consent system and displays the consent prompt.
- EataLyft records successful Direct Connect consent in the MariaDB `boxo_consents` table.
- The table stores the user reference, app ID, host client ID, consent version, timestamp and revocation timestamp.
- `POST /api/boxo/consent/revoke` revokes consent on Boxo and updates the local audit.
- Host-app logout calls `Boxo.logout()` to clear miniapp webview/session state. Logout does not revoke consent.
- Account deletion must revoke active Boxo consents before deleting the host user.

## Authentication and network configuration

The Direct Connect endpoint's authentication is configured through the Boxo partnership dashboard (for example outbound IP allowlisting or request signing). The EataLyft client does not attach the inbound payment Basic-auth header to this Direct Connect request.

Boxo → EataLyft payment callbacks use the host-app credentials configured in the Boxo dashboard. Keep `BOXO_CLIENT_SECRET` server-only. Do not enable Boxo's "Use access token" payment mode unless EataLyft adds and verifies the corresponding user-token validation contract.

## Configuration

Server-only:

- `BOXO_PLATFORM_URL`
- `BOXO_CLIENT_ID`
- `BOXO_CLIENT_SECRET`
- `BOXO_MINIAPP_APP_IDS`
- `BOXO_CONNECT_USER_FIELD` (default `user_data`; change only after Boxo sandbox confirmation)

Expo build-time public values:

- `EXPO_PUBLIC_BOXO_CLIENT_ID`
- `EXPO_PUBLIC_BOXO_MINIAPP_ID`
- `EXPO_PUBLIC_API_BASE_URL`

The client ID and app ID are identifiers, not secrets. Never expose `BOXO_CLIENT_SECRET`.

## Not yet enabled

A miniapp category remains disabled until its exact Boxo Showroom app ID, required user fields, currency support, sandbox availability and settlement/refund rules are confirmed. No Boxo app ID or production credential is inferred or fabricated.
