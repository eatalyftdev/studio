# WHATSAPP-OTP.md — Meta Cloud API verification (confirmed 2026-09-21)

> Sources: `developers.facebook.com` (Message API v23–v25, copy-code auth
> templates June 2026), community skill refs (hookdeck `whatsapp-webhooks`,
> wats Toolkit), plus in-repo `src/lib/whatsapp/*` and
> `src/app/api/webhooks/whatsapp/route.ts` (already implements handshake +
> HMAC + CRM ticks on v25.0). Docs win over the prompt — deltas flagged ⚠️.

## 1. Send endpoint + version (confirmed)

- `POST https://graph.facebook.com/v{API_VERSION}/{PHONE_NUMBER_ID}/messages`
  (`v25.0` in-repo default via `WHATSAPP_API_VERSION`; v23–v25 documented).
- Auth: `Authorization: Bearer <system-user access token>`.
- Body: `{ messaging_product: 'whatsapp', recipient_type: 'individual',
  to: '<E.164 digits>', type: 'template',
  template: { name, language: { code }, components } }`.
- Response: `{ contacts: [{ input, wa_id }], messages: [{ id: 'wamid…' }] }`.
  The `wamid` is the delivery-tracking key for webhook statuses.

## 2. Authentication templates — OTP (confirmed)

- Category `AUTHENTICATION`, fixed preset text (`<VERIFICATION_CODE> is your
  verification code.`), optional security disclaimer + expiry footer
  (`code_expiration_minutes` 1–90), **no URLs/media/emoji**.
- Buttons: **copy-code** (universal), **one-tap autofill** (preferred UX;
  falls back to copy-code when handshake validation fails), **zero-tap**
  (Android only, else copy-code). iOS 26+ also surfaces keyboard suggestions.
- Created via Message Templates API; **auth templates auto-approve**.
- ⚠️ The prompt's "button parameter" = for copy-code sends, the OTP goes in
  the **body text parameter AND the button URL parameter** (Meta binds
  `code=otp{{1}}`). Our sender includes both.
- Template names + locales are **config** (`otp_copy_code` / `fr` variants),
  never hardcoded. Unapproved/paused templates → Meta 4xx → we surface a
  friendly error + offer the fallback channel (never crash, never retry-send).

## 3. Webhook: verification + signature (confirmed, already implemented)

- **GET**: `hub.mode=subscribe` + `hub.verify_token` match → return the raw
  `hub.challenge` body as text (no JSON). ✅ exists in
  `src/app/api/webhooks/whatsapp/route.ts`.
- **POST**: `X-Hub-Signature-256: sha256=<hex>`, HMAC-SHA256 over the **exact
  raw body bytes** with the **app secret** (not the token), timing-safe
  compare. Meta escapes non-ASCII — **never re-serialize**. ✅ exists.
- ⚠️ The prompt's "webhook endpoint /api/webhooks/whatsapp" **already exists**
  and drives the CRM inbox. We do NOT create a second endpoint — OTP delivery
  statuses hook into its `processStatus` (additive, 10 lines).
- **Statuses**: `sent | delivered | read | failed` (+ `errors[]` with
  `code/title`). Our OTP records update on each tick; `failed` carries the
  Meta reason for the logs UI.

## 4. Error codes + pricing/limits (confirmed at doc level)

- Auth failures → 401/400 with `error.message`; template problems surface as
  4xx with template names in the message; rate limiting as 429/131056-class.
  Exact numeric codes rotate by version — the adapter classifies by
  **status + message patterns** (`RATE_LIMITED`, `TEMPLATE_PAUSED`,
  `NOT_ON_WHATSAPP`, `QUOTA`, `TRANSIENT`) and never asserts a fixed list.
- Pricing is per-conversation (authentication category) with monthly free
  tier; messaging throughput tiers per number. Numbers live in the Meta
  dashboard, not here — the admin page links out, and spend tracking counts
  our sends (unit cost configured, default from docs at setup time).
- OTP TTL on send (`messageSendTtlSeconds`) mirrors our 5-min code expiry.

## 5. What this design reuses vs builds

- REUSE: `sendTemplateMessage` (retry, logging, dead-letter), webhook route
  (handshake, HMAC, CRM ticks), `sendOtpNotification` helper shape, vault
  (`integration_credentials`) for token/phone-ID/app-secret/verify-token.
- BUILD: `OtpChannel` seam + `WhatsAppChannel`, SMS/email stubs, OTP
  state machine + signup token, shared Redis+persisted block store, OTP
  tables migration, PWA + Expo screens, admin console, tests.
- `libphonenumber-js` is NOT installed — one `npm i libphonenumber-js`
  required (pure JS, no native changes). Turnstile loads via script tag
  (no package).
