# EataLyft — Repository Map

Indexed: 1304 files · 13 services · generation timestamp in manifest.json

## 1. Technology stack

| Layer | Technology |
|---|---|
| Web | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui |
| Auth | Firebase Auth (primary), custom HS256 session JWT (v1), bcrypt + Firestore role collections (v2) |
| Database | Firestore (primary), Supabase Postgres (payments/storage), Redis (BullMQ queues + cache) |
| Realtime | Socket.IO standalone server (`server/websocket.ts`) |
| Payments | MeSomb (mobile money, XAF integers) + payment microservice (`mesomb-microservice/`) |
| Email | Mailgun (`src/lib/mail/`) + React Email templates (`src/emails/`) |
| WhatsApp | Meta Cloud API (`src/lib/meta-whatsapp.ts`) + WAHA webhook bridge |
| AI | Google Genkit + Gemini (`src/ai/`), Python Jarvis agent (`eatalyft-jarvis/`) |
| Mobile | Expo / React Native — 4 apps: customer, driver, agent, vendor (`mobile/`) |
| Maps | Google Maps + geofire-common |
| Deploy | Vercel (web), Firebase App Hosting (alt), EAS Build (mobile), Render/Railway (services) |

## 2. Packages / services

- **docs** — 7 file(s) — Documentation
- **jarvis** — 33 file(s) — Python AI agent (skills, voice, bridge)
- **mesomb-microservice** — 5 file(s) — Payment microservice (MeSomb USSD/webhooks)
- **mobile-agent** — 23 file(s) — Delivery agent app
- **mobile-customer** — 43 file(s) — Customer app (rides, food, parcels, services)
- **mobile-driver** — 21 file(s) — Driver app
- **mobile-shared** — 14 file(s) — Shared mobile modules (api, socket, store, firebase)
- **mobile-vendor** — 21 file(s) — Vendor/restaurant app
- **root** — 38 file(s) — Root configuration
- **scripts** — 30 file(s) — Maintenance / migration scripts
- **supabase** — 24 file(s) — Supabase schema, migrations, seed
- **web** — 1041 file(s) — Next.js app — UI panels, API routes, auth, services (src/)
- **websocket-server** — 4 file(s) — Standalone Socket.IO engine (server/websocket.ts)

## 3. File classification

| Category | Count |
|---|---|
| source | 529 |
| page | 338 |
| api-route | 196 |
| config | 58 |
| mobile-screen | 52 |
| layout | 52 |
| docs | 20 |
| migration | 18 |
| asset | 13 |
| mobile-layout | 12 |
| manifest | 5 |
| security-rules | 3 |
| test | 3 |
| route-special | 3 |
| index-config | 2 |

## 4. API routes (Next.js route handlers)

**248 route handlers** across 196 files.

| Method | Path | File |
|---|---|---|
| DELETE | /api/admin/app-config | src/app/api/admin/app-config/route.ts |
| DELETE | /api/admin/email-templates | src/app/api/admin/email-templates/route.ts |
| DELETE | /api/admin/incidents | src/app/api/admin/incidents/route.ts |
| DELETE | /api/agency/stations | src/app/api/agency/stations/route.ts |
| DELETE | /api/auth/session | src/app/api/auth/session/route.ts |
| DELETE | /api/elyft/templates | src/app/api/elyft/templates/route.ts |
| DELETE | /api/rbac/roles/[roleId] | src/app/api/rbac/roles/[roleId]/route.ts |
| DELETE | /api/shop/categories | src/app/api/shop/categories/route.ts |
| DELETE | /api/shop/products | src/app/api/shop/products/route.ts |
| DELETE | /api/upload/documents | src/app/api/upload/documents/route.ts |
| GET | /api/admin/app-config | src/app/api/admin/app-config/route.ts |
| GET | /api/admin/app-screens | src/app/api/admin/app-screens/route.ts |
| GET | /api/admin/email-templates | src/app/api/admin/email-templates/route.ts |
| GET | /api/admin/env-vars | src/app/api/admin/env-vars/route.ts |
| GET | /api/admin/health-check | src/app/api/admin/health-check/route.ts |
| GET | /api/admin/incidents | src/app/api/admin/incidents/route.ts |
| GET | /api/admin/migration-status | src/app/api/admin/migration-status/route.ts |
| GET | /api/admin/send-password-resets | src/app/api/admin/send-password-resets/route.ts |
| GET | /api/admin/users/search | src/app/api/admin/users/search/route.ts |
| GET | /api/admin/waha/check | src/app/api/admin/waha/check/route.ts |
| GET | /api/admin/waha/logs | src/app/api/admin/waha/logs/route.ts |
| GET | /api/admin/waha/qr | src/app/api/admin/waha/qr/route.ts |
| GET | /api/admin/waha/status | src/app/api/admin/waha/status/route.ts |
| GET | /api/admin/whatsapp/health | src/app/api/admin/whatsapp/health/route.ts |
| GET | /api/admin/whatsapp/messages | src/app/api/admin/whatsapp/messages/route.ts |
| GET | /api/admin/whatsapp/meta-status | src/app/api/admin/whatsapp/meta-status/route.ts |
| GET | /api/admin/whatsapp/templates | src/app/api/admin/whatsapp/templates/route.ts |
| GET | /api/agency/station-report | src/app/api/agency/station-report/route.ts |
| GET | /api/agency/stations | src/app/api/agency/stations/route.ts |
| GET | /api/ai/order-status | src/app/api/ai/order-status/route.ts |
| GET | /api/ai/user-profile | src/app/api/ai/user-profile/route.ts |
| GET | /api/app-config | src/app/api/app-config/route.ts |
| GET | /api/auth/check-phone | src/app/api/auth/check-phone/route.ts |
| GET | /api/auth/me | src/app/api/auth/me/route.ts |
| GET | /api/auth/relay | src/app/api/auth/relay/route.ts |
| GET | /api/auth/validate-referral | src/app/api/auth/validate-referral/route.ts |
| GET | /api/chat/phone | src/app/api/chat/phone/route.ts |
| GET | /api/data/doc | src/app/api/data/doc/route.ts |
| GET | /api/data/jobs | src/app/api/data/jobs/route.ts |
| GET | /api/data/orders | src/app/api/data/orders/route.ts |
| GET | /api/data/parcels | src/app/api/data/parcels/route.ts |
| GET | /api/data/requests | src/app/api/data/requests/route.ts |
| GET | /api/data/reviews | src/app/api/data/reviews/route.ts |
| GET | /api/data/rides | src/app/api/data/rides/route.ts |
| GET | /api/data/wallet | src/app/api/data/wallet/route.ts |
| GET | /api/drivers/nearby | src/app/api/drivers/nearby/route.ts |
| GET | /api/elyft/history | src/app/api/elyft/history/route.ts |
| GET | /api/elyft/templates | src/app/api/elyft/templates/route.ts |
| GET | /api/email/campaign | src/app/api/email/campaign/route.ts |
| GET | /api/email/triggers | src/app/api/email/triggers/route.ts |
| GET | /api/email/triggers/samples | src/app/api/email/triggers/samples/route.ts |
| GET | /api/health | src/app/api/health/route.ts |
| GET | /api/health/bus | src/app/api/health/bus/route.ts |
| GET | /api/health/database | src/app/api/health/database/route.ts |
| GET | /api/health/dispatch | src/app/api/health/dispatch/route.ts |
| GET | /api/health/food | src/app/api/health/food/route.ts |
| GET | /api/health/payments | src/app/api/health/payments/route.ts |
| GET | /api/health/rides | src/app/api/health/rides/route.ts |
| GET | /api/health/wallet | src/app/api/health/wallet/route.ts |
| GET | /api/jobs/nearby | src/app/api/jobs/nearby/route.ts |
| GET | /api/ledger/export | src/app/api/ledger/export/route.ts |
| GET | /api/migrate/preflight | src/app/api/migrate/preflight/route.ts |
| GET | /api/migrate/stats | src/app/api/migrate/stats/route.ts |
| GET | /api/payments/status | src/app/api/payments/status/route.ts |
| GET | /api/profile/me | src/app/api/profile/me/route.ts |
| GET | /api/public/incidents | src/app/api/public/incidents/route.ts |
| GET | /api/rbac/check-access | src/app/api/rbac/check-access/route.ts |
| GET | /api/rbac/permissions | src/app/api/rbac/permissions/route.ts |
| GET | /api/rbac/roles | src/app/api/rbac/roles/route.ts |
| GET | /api/rides/fetch | src/app/api/rides/fetch/route.ts |
| GET | /api/services/food/fetch | src/app/api/services/food/fetch/route.ts |
| GET | /api/settings | src/app/api/settings/route.ts |
| GET | /api/shop/categories | src/app/api/shop/categories/route.ts |
| GET | /api/shop/orders | src/app/api/shop/orders/route.ts |
| GET | /api/shop/products | src/app/api/shop/products/route.ts |
| GET | /api/shop/profile | src/app/api/shop/profile/route.ts |
| GET | /api/shop/wallet | src/app/api/shop/wallet/route.ts |
| GET | /api/src/app/auth/callback | src/app/auth/callback/route.ts |
| GET | /api/src/app/auth/confirm | src/app/auth/confirm/route.ts |
| GET | /api/status | src/app/api/status/route.ts |
| GET | /api/transactions/[reference] | src/app/api/transactions/[reference]/route.ts |
| GET | /api/upload/documents | src/app/api/upload/documents/route.ts |
| GET | /api/v1/admin/anomalies | src/app/api/v1/admin/anomalies/route.ts |
| GET | /api/v1/admin/drivers/active | src/app/api/v1/admin/drivers/active/route.ts |
| GET | /api/v1/admin/health | src/app/api/v1/admin/health/route.ts |
| GET | /api/v1/admin/metrics | src/app/api/v1/admin/metrics/route.ts |
| GET | /api/v1/admin/reports/daily | src/app/api/v1/admin/reports/daily/route.ts |
| GET | /api/v1/auth/phone/[phone] | src/app/api/v1/auth/phone/[phone]/route.ts |
| GET | /api/v1/orders/[id]/track | src/app/api/v1/orders/[id]/track/route.ts |
| GET | /api/v1/parcels/[id]/eta | src/app/api/v1/parcels/[id]/eta/route.ts |
| GET | /api/v1/parcels/[id]/track | src/app/api/v1/parcels/[id]/track/route.ts |
| GET | /api/v1/restaurants | src/app/api/v1/restaurants/route.ts |
| GET | /api/v1/restaurants/[id]/menu | src/app/api/v1/restaurants/[id]/menu/route.ts |
| GET | /api/v1/rides/[id]/status | src/app/api/v1/rides/[id]/status/route.ts |
| GET | /api/v1/wallet/balance | src/app/api/v1/wallet/balance/route.ts |
| GET | /api/v1/wallet/transactions | src/app/api/v1/wallet/transactions/route.ts |
| GET | /api/v2/auth/me | src/app/api/v2/auth/me/route.ts |
| GET | /api/webhook/waha | src/app/api/webhook/waha/route.ts |
| GET | /api/webhooks/whatsapp | src/app/api/webhooks/whatsapp/route.ts |
| GET | /api/whatsapp/conversations | src/app/api/whatsapp/conversations/route.ts |
| GET | /api/whatsapp/conversations/[wa_id]/messages | src/app/api/whatsapp/conversations/[wa_id]/messages/route.ts |
| GET | /api/whatsapp/meta-webhook | src/app/api/whatsapp/meta-webhook/route.ts |
| HEAD | /api/health | src/app/api/health/route.ts |
| HEAD | /api/upload/documents | src/app/api/upload/documents/route.ts |
| OPTIONS | /api/admin/whatsapp/broadcast | src/app/api/admin/whatsapp/broadcast/route.ts |
| OPTIONS | /api/bus/book-trip | src/app/api/bus/book-trip/route.ts |
| OPTIONS | /api/migrate/preflight | src/app/api/migrate/preflight/route.ts |
| OPTIONS | /api/migrate/run | src/app/api/migrate/run/route.ts |
| OPTIONS | /api/migrate/stats | src/app/api/migrate/stats/route.ts |
| OPTIONS | /api/v2/auth/login | src/app/api/v2/auth/login/route.ts |
| OPTIONS | /api/v2/auth/logout | src/app/api/v2/auth/logout/route.ts |
| OPTIONS | /api/v2/auth/me | src/app/api/v2/auth/me/route.ts |
| OPTIONS | /api/v2/auth/refresh | src/app/api/v2/auth/refresh/route.ts |
| OPTIONS | /api/v2/auth/signup | src/app/api/v2/auth/signup/route.ts |
| PATCH | /api/admin/app-config | src/app/api/admin/app-config/route.ts |
| PATCH | /api/admin/app-screens | src/app/api/admin/app-screens/route.ts |
| PATCH | /api/admin/incidents | src/app/api/admin/incidents/route.ts |
| PATCH | /api/profile/me | src/app/api/profile/me/route.ts |
| PATCH | /api/shop/orders | src/app/api/shop/orders/route.ts |
| PATCH | /api/shop/products | src/app/api/shop/products/route.ts |
| PATCH | /api/shop/profile | src/app/api/shop/profile/route.ts |
| PATCH | /api/station/update-ticket | src/app/api/station/update-ticket/route.ts |
| PATCH | /api/whatsapp/conversations/[wa_id]/status | src/app/api/whatsapp/conversations/[wa_id]/status/route.ts |
| POST | /api/admin/app-screens | src/app/api/admin/app-screens/route.ts |
| POST | /api/admin/backfill-public-ids | src/app/api/admin/backfill-public-ids/route.ts |
| POST | /api/admin/bootstrap | src/app/api/admin/bootstrap/route.ts |
| POST | /api/admin/clear-cache | src/app/api/admin/clear-cache/route.ts |
| POST | /api/admin/clear-email-logs | src/app/api/admin/clear-email-logs/route.ts |
| POST | /api/admin/clear-password-flag | src/app/api/admin/clear-password-flag/route.ts |
| POST | /api/admin/collect-cash | src/app/api/admin/collect-cash/route.ts |
| POST | /api/admin/db-setup | src/app/api/admin/db-setup/route.ts |
| POST | /api/admin/email-templates | src/app/api/admin/email-templates/route.ts |
| POST | /api/admin/env-vars | src/app/api/admin/env-vars/route.ts |
| POST | /api/admin/fix-admin-claim | src/app/api/admin/fix-admin-claim/route.ts |
| POST | /api/admin/flush | src/app/api/admin/flush/route.ts |
| POST | /api/admin/incidents | src/app/api/admin/incidents/route.ts |
| POST | /api/admin/jobs/run | src/app/api/admin/jobs/run/route.ts |
| POST | /api/admin/magic-link | src/app/api/admin/magic-link/route.ts |
| POST | /api/admin/modules/toggle | src/app/api/admin/modules/toggle/route.ts |
| POST | /api/admin/refund | src/app/api/admin/refund/route.ts |
| POST | /api/admin/seed-app-config | src/app/api/admin/seed-app-config/route.ts |
| POST | /api/admin/send-password-resets | src/app/api/admin/send-password-resets/route.ts |
| POST | /api/admin/waha/resend | src/app/api/admin/waha/resend/route.ts |
| POST | /api/admin/waha/restart | src/app/api/admin/waha/restart/route.ts |
| POST | /api/admin/whatsapp/broadcast | src/app/api/admin/whatsapp/broadcast/route.ts |
| POST | /api/admin/whatsapp/seed-templates | src/app/api/admin/whatsapp/seed-templates/route.ts |
| POST | /api/admin/whatsapp/send-template | src/app/api/admin/whatsapp/send-template/route.ts |
| POST | /api/admin/whatsapp/send-text | src/app/api/admin/whatsapp/send-text/route.ts |
| POST | /api/agency/create-sub-manager | src/app/api/agency/create-sub-manager/route.ts |
| POST | /api/agency/stations | src/app/api/agency/stations/route.ts |
| POST | /api/agency/validate-ticket | src/app/api/agency/validate-ticket/route.ts |
| POST | /api/ai/book-ride | src/app/api/ai/book-ride/route.ts |
| POST | /api/ai/order-food | src/app/api/ai/order-food/route.ts |
| POST | /api/ai/send-parcel | src/app/api/ai/send-parcel/route.ts |
| POST | /api/auth/check-email | src/app/api/auth/check-email/route.ts |
| POST | /api/auth/delete-account | src/app/api/auth/delete-account/route.ts |
| POST | /api/auth/logout | src/app/api/auth/logout/route.ts |
| POST | /api/auth/otp | src/app/api/auth/otp/route.ts |
| POST | /api/auth/session | src/app/api/auth/session/route.ts |
| POST | /api/auth/set-role | src/app/api/auth/set-role/route.ts |
| POST | /api/auth/signup | src/app/api/auth/signup/route.ts |
| POST | /api/auth/verify-recaptcha | src/app/api/auth/verify-recaptcha/route.ts |
| POST | /api/broadcast | src/app/api/broadcast/route.ts |
| POST | /api/bus/book-trip | src/app/api/bus/book-trip/route.ts |
| POST | /api/bus/manifest | src/app/api/bus/manifest/route.ts |
| POST | /api/data/accept-request | src/app/api/data/accept-request/route.ts |
| POST | /api/elyft/chat | src/app/api/elyft/chat/route.ts |
| POST | /api/elyft/send | src/app/api/elyft/send/route.ts |
| POST | /api/elyft/templates | src/app/api/elyft/templates/route.ts |
| POST | /api/email/campaign | src/app/api/email/campaign/route.ts |
| POST | /api/email/compose | src/app/api/email/compose/route.ts |
| POST | /api/email/invoice | src/app/api/email/invoice/route.ts |
| POST | /api/email/password-reset | src/app/api/email/password-reset/route.ts |
| POST | /api/email/register | src/app/api/email/register/route.ts |
| POST | /api/email/send | src/app/api/email/send/route.ts |
| POST | /api/email/test-send | src/app/api/email/test-send/route.ts |
| POST | /api/email/triggers | src/app/api/email/triggers/route.ts |
| POST | /api/email/triggers/samples | src/app/api/email/triggers/samples/route.ts |
| POST | /api/email/verify-sender | src/app/api/email/verify-sender/route.ts |
| POST | /api/jarvis | src/app/api/jarvis/route.ts |
| POST | /api/jarvis/webhook | src/app/api/jarvis/webhook/route.ts |
| POST | /api/location/update | src/app/api/location/update/route.ts |
| POST | /api/mesomb/callback | src/app/api/mesomb/callback/route.ts |
| POST | /api/migrate/run | src/app/api/migrate/run/route.ts |
| POST | /api/payments | src/app/api/payments/route.ts |
| POST | /api/payments/initiate | src/app/api/payments/initiate/route.ts |
| POST | /api/rbac/assign-role | src/app/api/rbac/assign-role/route.ts |
| POST | /api/rbac/check-access | src/app/api/rbac/check-access/route.ts |
| POST | /api/rbac/roles | src/app/api/rbac/roles/route.ts |
| POST | /api/rides/accept | src/app/api/rides/accept/route.ts |
| POST | /api/rides/arrived | src/app/api/rides/arrived/route.ts |
| POST | /api/rides/cancel | src/app/api/rides/cancel/route.ts |
| POST | /api/rides/complete | src/app/api/rides/complete/route.ts |
| POST | /api/rides/request | src/app/api/rides/request/route.ts |
| POST | /api/rides/start | src/app/api/rides/start/route.ts |
| POST | /api/s3/delete | src/app/api/s3/delete/route.ts |
| POST | /api/s3/presign | src/app/api/s3/presign/route.ts |
| POST | /api/s3/upload-url | src/app/api/s3/upload-url/route.ts |
| POST | /api/services/admin-assign | src/app/api/services/admin-assign/route.ts |
| POST | /api/services/assign | src/app/api/services/assign/route.ts |
| POST | /api/services/complete | src/app/api/services/complete/route.ts |
| POST | /api/services/create | src/app/api/services/create/route.ts |
| POST | /api/services/food/admin-assign | src/app/api/services/food/admin-assign/route.ts |
| POST | /api/services/food/complete | src/app/api/services/food/complete/route.ts |
| POST | /api/services/food/create | src/app/api/services/food/create/route.ts |
| POST | /api/services/food/vendor-ready | src/app/api/services/food/vendor-ready/route.ts |
| POST | /api/services/handyman/create | src/app/api/services/handyman/create/route.ts |
| POST | /api/services/parcel/admin-assign | src/app/api/services/parcel/admin-assign/route.ts |
| POST | /api/services/parcel/complete | src/app/api/services/parcel/complete/route.ts |
| POST | /api/services/parcel/create | src/app/api/services/parcel/create/route.ts |
| POST | /api/services/vendor-ready | src/app/api/services/vendor-ready/route.ts |
| POST | /api/settings | src/app/api/settings/route.ts |
| POST | /api/shop/categories | src/app/api/shop/categories/route.ts |
| POST | /api/shop/products | src/app/api/shop/products/route.ts |
| POST | /api/src/api/admin/collect-cash | src/api/admin/collect-cash/route.ts |
| POST | /api/src/api/mesomb/callback | src/api/mesomb/callback/route.ts |
| POST | /api/station/book-seat | src/app/api/station/book-seat/route.ts |
| POST | /api/trips/auto-complete | src/app/api/trips/auto-complete/route.ts |
| POST | /api/trips/update-status | src/app/api/trips/update-status/route.ts |
| POST | /api/upload/documents | src/app/api/upload/documents/route.ts |
| POST | /api/v1/admin/refund | src/app/api/v1/admin/refund/route.ts |
| POST | /api/v1/orders | src/app/api/v1/orders/route.ts |
| POST | /api/v1/orders/[id]/cancel | src/app/api/v1/orders/[id]/cancel/route.ts |
| POST | /api/v1/parcels/send | src/app/api/v1/parcels/send/route.ts |
| POST | /api/v1/rides/[id]/cancel | src/app/api/v1/rides/[id]/cancel/route.ts |
| POST | /api/v1/rides/request | src/app/api/v1/rides/request/route.ts |
| POST | /api/v1/wallet/pay | src/app/api/v1/wallet/pay/route.ts |
| POST | /api/v2/auth/login | src/app/api/v2/auth/login/route.ts |
| POST | /api/v2/auth/logout | src/app/api/v2/auth/logout/route.ts |
| POST | /api/v2/auth/refresh | src/app/api/v2/auth/refresh/route.ts |
| POST | /api/v2/auth/signup | src/app/api/v2/auth/signup/route.ts |
| POST | /api/wallet/credit | src/app/api/wallet/credit/route.ts |
| POST | /api/wallet/debit | src/app/api/wallet/debit/route.ts |
| POST | /api/wallet/lookup | src/app/api/wallet/lookup/route.ts |
| POST | /api/wallet/transfer | src/app/api/wallet/transfer/route.ts |
| POST | /api/webhook/mesomb | src/app/api/webhook/mesomb/route.ts |
| POST | /api/webhook/waha | src/app/api/webhook/waha/route.ts |
| POST | /api/webhooks/eatalyft | src/app/api/webhooks/eatalyft/route.ts |
| POST | /api/webhooks/whatsapp | src/app/api/webhooks/whatsapp/route.ts |
| POST | /api/whatsapp/conversations/[wa_id]/messages | src/app/api/whatsapp/conversations/[wa_id]/messages/route.ts |
| POST | /api/whatsapp/conversations/[wa_id]/read | src/app/api/whatsapp/conversations/[wa_id]/read/route.ts |
| POST | /api/whatsapp/meta-webhook | src/app/api/whatsapp/meta-webhook/route.ts |
| POST | /api/whatsapp/opt-in | src/app/api/whatsapp/opt-in/route.ts |
| POST | /api/whatsapp/send | src/app/api/whatsapp/send/route.ts |
| PUT | /api/admin/email-templates | src/app/api/admin/email-templates/route.ts |
| PUT | /api/elyft/templates | src/app/api/elyft/templates/route.ts |
| PUT | /api/rbac/roles/[roleId] | src/app/api/rbac/roles/[roleId]/route.ts |
| PUT | /api/whatsapp/opt-in | src/app/api/whatsapp/opt-in/route.ts |

## 5. Pages & layouts

**390 page/layout routes** (Next.js app dir).

- `layout /admin` → `src/app/admin/layout.tsx`
- `layout /agency` → `src/app/agency/layout.tsx`
- `layout /agency/signup` → `src/app/agency/signup/layout.tsx`
- `layout /agent` → `src/app/agent/layout.tsx`
- `layout /agent/login` → `src/app/agent/login/layout.tsx`
- `layout /bento` → `src/app/bento/layout.tsx`
- `layout /bus` → `src/app/bus/layout.tsx`
- `layout /contact` → `src/app/contact/layout.tsx`
- `layout /cookie-policy` → `src/app/cookie-policy/layout.tsx`
- `layout /creator` → `src/app/creator/layout.tsx`
- `layout /creator/signup` → `src/app/creator/signup/layout.tsx`
- `layout /dispatch` → `src/app/dispatch/layout.tsx`
- `layout /driver` → `src/app/driver/layout.tsx`
- `layout /driver/login` → `src/app/driver/login/layout.tsx`
- `layout /driver/signup` → `src/app/driver/signup/layout.tsx`
- `layout /faq` → `src/app/faq/layout.tsx`
- `layout /food` → `src/app/food/layout.tsx`
- `layout /forgot-password` → `src/app/forgot-password/layout.tsx`
- `layout /handyman` → `src/app/handyman/layout.tsx`
- `layout /handyman/signup` → `src/app/handyman/signup/layout.tsx`
- `layout /hotel` → `src/app/hotel/layout.tsx`
- `layout /hotel/signup` → `src/app/hotel/signup/layout.tsx`
- `layout /hotels` → `src/app/hotels/layout.tsx`
- `layout /launch` → `src/app/launch/layout.tsx`
- `layout /layout.tsx` → `src/app/layout.tsx`
- `layout /ledger` → `src/app/ledger/layout.tsx`
- `layout /marketing` → `src/app/marketing/layout.tsx`
- `layout /nanny` → `src/app/nanny/layout.tsx`
- `layout /nanny/signup` → `src/app/nanny/signup/layout.tsx`
- `layout /parcel` → `src/app/parcel/layout.tsx`
- `layout /privacy` → `src/app/privacy/layout.tsx`
- `layout /ride` → `src/app/ride/layout.tsx`
- `layout /services` → `src/app/services/layout.tsx`
- `layout /services/bus` → `src/app/services/bus/layout.tsx`
- `layout /services/food` → `src/app/services/food/layout.tsx`
- `layout /services/handyman` → `src/app/services/handyman/layout.tsx`
- `layout /services/hotel` → `src/app/services/hotel/layout.tsx`
- `layout /services/nanny` → `src/app/services/nanny/layout.tsx`
- `layout /services/parcel` → `src/app/services/parcel/layout.tsx`
- `layout /services/ride` → `src/app/services/ride/layout.tsx`
- `layout /services/travel` → `src/app/services/travel/layout.tsx`
- `layout /settle/[type]/[id]` → `src/app/settle/[type]/[id]/layout.tsx`
- `layout /shop/dashboard` → `src/app/shop/dashboard/layout.tsx`
- `layout /station` → `src/app/station/layout.tsx`
- `layout /terms` → `src/app/terms/layout.tsx`
- `layout /track` → `src/app/track/layout.tsx`
- `layout /travel` → `src/app/travel/layout.tsx`
- `layout /user/login` → `src/app/user/login/layout.tsx`
- `layout /user/signup` → `src/app/user/signup/layout.tsx`
- `layout /vendor` → `src/app/vendor/layout.tsx`
- `layout /vendor/login` → `src/app/vendor/login/layout.tsx`
- `layout /vendor/signup` → `src/app/vendor/signup/layout.tsx`
- `page /admin` → `src/app/admin/page.tsx`
- `page /admin/analytics/bus` → `src/app/admin/analytics/bus/page.tsx`
- `page /admin/app-config` → `src/app/admin/app-config/page.tsx`
- `page /admin/app-screens` → `src/app/admin/app-screens/page.tsx`
- `page /admin/change-password` → `src/app/admin/change-password/page.tsx`
- `page /admin/dashboard` → `src/app/admin/dashboard/page.tsx`
- `page /admin/dispatch/dashboard` → `src/app/admin/dispatch/dashboard/page.tsx`
- `page /admin/dispatch/login` → `src/app/admin/dispatch/login/page.tsx`
- `page /admin/dispatch/signup` → `src/app/admin/dispatch/signup/page.tsx`
- `page /admin/elyft-ai` → `src/app/admin/elyft-ai/page.tsx`
- `page /admin/food/categories` → `src/app/admin/food/categories/page.tsx`
- `page /admin/kyc` → `src/app/admin/kyc/page.tsx`
- `page /admin/login` → `src/app/admin/login/page.tsx`
- `page /admin/management/accountants` → `src/app/admin/management/accountants/page.tsx`
- `page /admin/management/admins` → `src/app/admin/management/admins/page.tsx`
- `page /admin/management/agencies` → `src/app/admin/management/agencies/page.tsx`
- `page /admin/management/assets` → `src/app/admin/management/assets/page.tsx`
- `page /admin/management/blog` → `src/app/admin/management/blog/page.tsx`
- `page /admin/management/broadcasts` → `src/app/admin/management/broadcasts/page.tsx`
- `page /admin/management/bus-tickets` → `src/app/admin/management/bus-tickets/page.tsx`
- `page /admin/management/campaigns` → `src/app/admin/management/campaigns/page.tsx`
- `page /admin/management/chat-monitor` → `src/app/admin/management/chat-monitor/page.tsx`
- `page /admin/management/commissions` → `src/app/admin/management/commissions/page.tsx`
- `page /admin/management/customers` → `src/app/admin/management/customers/page.tsx`
- `page /admin/management/delivery-agents` → `src/app/admin/management/delivery-agents/page.tsx`
- `page /admin/management/destinations` → `src/app/admin/management/destinations/page.tsx`
- `page /admin/management/dispatch` → `src/app/admin/management/dispatch/page.tsx`
- `page /admin/management/dispatchers` → `src/app/admin/management/dispatchers/page.tsx`
- `page /admin/management/drivers` → `src/app/admin/management/drivers/page.tsx`
- `page /admin/management/el-registry` → `src/app/admin/management/el-registry/page.tsx`
- `page /admin/management/email-compose` → `src/app/admin/management/email-compose/page.tsx`
- `page /admin/management/email-logs` → `src/app/admin/management/email-logs/page.tsx`
- `page /admin/management/email-templates` → `src/app/admin/management/email-templates/page.tsx`
- `page /admin/management/faqs` → `src/app/admin/management/faqs/page.tsx`
- `page /admin/management/fleet` → `src/app/admin/management/fleet/page.tsx`
- `page /admin/management/food-orders` → `src/app/admin/management/food-orders/page.tsx`
- `page /admin/management/handyman-jobs` → `src/app/admin/management/handyman-jobs/page.tsx`
- `page /admin/management/handymen` → `src/app/admin/management/handymen/page.tsx`
- `page /admin/management/hotel-bookings` → `src/app/admin/management/hotel-bookings/page.tsx`
- `page /admin/management/hotels` → `src/app/admin/management/hotels/page.tsx`
- `page /admin/management/influencers` → `src/app/admin/management/influencers/page.tsx`
- `page /admin/management/jarvis` → `src/app/admin/management/jarvis/page.tsx`
- `page /admin/management/menu` → `src/app/admin/management/menu/page.tsx`
- `page /admin/management/messages` → `src/app/admin/management/messages/page.tsx`
- `page /admin/management/nanny` → `src/app/admin/management/nanny/page.tsx`
- `page /admin/management/nanny-jobs` → `src/app/admin/management/nanny-jobs/page.tsx`
- `page /admin/management/orders` → `src/app/admin/management/orders/page.tsx`
- `page /admin/management/parcels` → `src/app/admin/management/parcels/page.tsx`
- `page /admin/management/partners` → `src/app/admin/management/partners/page.tsx`
- `page /admin/management/payouts` → `src/app/admin/management/payouts/page.tsx`
- `page /admin/management/promotions` → `src/app/admin/management/promotions/page.tsx`
- `page /admin/management/properties` → `src/app/admin/management/properties/page.tsx`
- `page /admin/management/rides` → `src/app/admin/management/rides/page.tsx`
- `page /admin/management/roles` → `src/app/admin/management/roles/page.tsx`
- `page /admin/management/rooms` → `src/app/admin/management/rooms/page.tsx`
- `page /admin/management/server-logs` → `src/app/admin/management/server-logs/page.tsx`
- `page /admin/management/shops` → `src/app/admin/management/shops/page.tsx`
- `page /admin/management/stations` → `src/app/admin/management/stations/page.tsx`
- `page /admin/management/sub-agents` → `src/app/admin/management/sub-agents/page.tsx`
- `page /admin/management/subscriptions` → `src/app/admin/management/subscriptions/page.tsx`
- `page /admin/management/system-updates` → `src/app/admin/management/system-updates/page.tsx`
- `page /admin/management/testimonials` → `src/app/admin/management/testimonials/page.tsx`
- `page /admin/management/tickets` → `src/app/admin/management/tickets/page.tsx`
- `page /admin/management/tickets/[ticketId]` → `src/app/admin/management/tickets/[ticketId]/page.tsx`
- `page /admin/management/transactions` → `src/app/admin/management/transactions/page.tsx`
- `page /admin/management/travel` → `src/app/admin/management/travel/page.tsx`
- `page /admin/management/travel-deals` → `src/app/admin/management/travel-deals/page.tsx`
- `page /admin/management/trips` → `src/app/admin/management/trips/page.tsx`
- `page /admin/management/users` → `src/app/admin/management/users/page.tsx`
- `page /admin/management/users/[userId]/edit` → `src/app/admin/management/users/[userId]/edit/page.tsx`
- `page /admin/management/users/[userId]/wallet` → `src/app/admin/management/users/[userId]/wallet/page.tsx`
- `page /admin/management/vendors` → `src/app/admin/management/vendors/page.tsx`
- `page /admin/migrate` → `src/app/admin/migrate/page.tsx`
- `page /admin/migration` → `src/app/admin/migration/page.tsx`
- `page /admin/modules` → `src/app/admin/modules/page.tsx`
- `page /admin/notifications` → `src/app/admin/notifications/page.tsx`
- `page /admin/profile` → `src/app/admin/profile/page.tsx`
- `page /admin/profile/logs` → `src/app/admin/profile/logs/page.tsx`
- `page /admin/send-password-resets` → `src/app/admin/send-password-resets/page.tsx`
- `page /admin/settings/bus` → `src/app/admin/settings/bus/page.tsx`
- `page /admin/settings/email` → `src/app/admin/settings/email/page.tsx`
- `page /admin/settings/env-manager` → `src/app/admin/settings/env-manager/page.tsx`
- `page /admin/settings/health` → `src/app/admin/settings/health/page.tsx`
- `page /admin/settings/incidents` → `src/app/admin/settings/incidents/page.tsx`
- `page /admin/settings/integrations` → `src/app/admin/settings/integrations/page.tsx`
- `page /admin/settings/jobs` → `src/app/admin/settings/jobs/page.tsx`
- `page /admin/settings/loyalty` → `src/app/admin/settings/loyalty/page.tsx`
- `page /admin/settings/modules` → `src/app/admin/settings/modules/page.tsx`
- `page /admin/settings/parcels` → `src/app/admin/settings/parcels/page.tsx`
- `page /admin/settings/payments` → `src/app/admin/settings/payments/page.tsx`
- `page /admin/settings/proximity` → `src/app/admin/settings/proximity/page.tsx`
- `page /admin/settings/rides` → `src/app/admin/settings/rides/page.tsx`
- `page /admin/settings/seo` → `src/app/admin/settings/seo/page.tsx`
- `page /admin/settings/system` → `src/app/admin/settings/system/page.tsx`
- `page /admin/settings/system/seed` → `src/app/admin/settings/system/seed/page.tsx`
- `page /admin/settings/third-party` → `src/app/admin/settings/third-party/page.tsx`
- `page /admin/setup` → `src/app/admin/setup/page.tsx`
- `page /admin/signup` → `src/app/admin/signup/page.tsx`
- `page /admin/tracking` → `src/app/admin/tracking/page.tsx`
- `page /admin/whatsapp` → `src/app/admin/whatsapp/page.tsx`
- `page /admin/whatsapp/broadcast` → `src/app/admin/whatsapp/broadcast/page.tsx`
- `page /admin/whatsapp/crm` → `src/app/admin/whatsapp/crm/page.tsx`
- `page /agency` → `src/app/agency/page.tsx`
- `page /agency/dashboard` → `src/app/agency/dashboard/page.tsx`
- `page /agency/fleet` → `src/app/agency/fleet/page.tsx`
- `page /agency/fleet/new` → `src/app/agency/fleet/new/page.tsx`
- `page /agency/hubs` → `src/app/agency/hubs/page.tsx`
- `page /agency/insights` → `src/app/agency/insights/page.tsx`
- `page /agency/intelligence` → `src/app/agency/intelligence/page.tsx`
- `page /agency/login` → `src/app/agency/login/page.tsx`
- `page /agency/profile` → `src/app/agency/profile/page.tsx`
- `page /agency/scan` → `src/app/agency/scan/page.tsx`
- `page /agency/signup` → `src/app/agency/signup/page.tsx`
- `page /agency/signup/join` → `src/app/agency/signup/join/page.tsx`
- `page /agency/signup/login` → `src/app/agency/signup/login/page.tsx`
- `page /agency/stations` → `src/app/agency/stations/page.tsx`
- `page /agency/sub-accounts` → `src/app/agency/sub-accounts/page.tsx`
- `page /agency/sub-agents` → `src/app/agency/sub-agents/page.tsx`
- `page /agency/tickets` → `src/app/agency/tickets/page.tsx`
- `page /agency/trips` → `src/app/agency/trips/page.tsx`
- `page /agency/trips/[tripId]/manifest` → `src/app/agency/trips/[tripId]/manifest/page.tsx`
- `page /agency/trips/[tripId]/seats` → `src/app/agency/trips/[tripId]/seats/page.tsx`
- `page /agency/trips/new` → `src/app/agency/trips/new/page.tsx`
- `page /agency/wallet` → `src/app/agency/wallet/page.tsx`
- `page /agent` → `src/app/agent/page.tsx`
- `page /agent/chats` → `src/app/agent/chats/page.tsx`
- `page /agent/dashboard` → `src/app/agent/dashboard/page.tsx`
- `page /agent/delivery/[deliveryId]` → `src/app/agent/delivery/[deliveryId]/page.tsx`
- `page /agent/history` → `src/app/agent/history/page.tsx`
- `page /agent/login` → `src/app/agent/login/page.tsx`
- `page /agent/orders` → `src/app/agent/orders/page.tsx`
- `page /agent/payouts` → `src/app/agent/payouts/page.tsx`
- `page /agent/pending` → `src/app/agent/pending/page.tsx`
- `page /agent/profile` → `src/app/agent/profile/page.tsx`
- `page /agent/ride/[rideId]` → `src/app/agent/ride/[rideId]/page.tsx`
- `page /agent/ride/[rideId]/complete` → `src/app/agent/ride/[rideId]/complete/page.tsx`
- `page /agent/signup` → `src/app/agent/signup/page.tsx`
- `page /agent/wallet` → `src/app/agent/wallet/page.tsx`
- `page /app-entry` → `src/app/app-entry/page.tsx`
- `page /auth/bootstrap` → `src/app/auth/bootstrap/page.tsx`
- `page /auth/pending` → `src/app/auth/pending/page.tsx`
- `page /auth/reset-password` → `src/app/auth/reset-password/page.tsx`
- `page /bento` → `src/app/bento/page.tsx`
- `page /blog` → `src/app/blog/page.tsx`
- `page /blog/[slug]` → `src/app/blog/[slug]/page.tsx`
- `page /bus` → `src/app/bus/page.tsx`
- `page /bus/[tripId]/book` → `src/app/bus/[tripId]/book/page.tsx`
- `page /bus/[tripId]/seats` → `src/app/bus/[tripId]/seats/page.tsx`
- `page /bus/login` → `src/app/bus/login/page.tsx`
- `page /bus/success/[bookingId]` → `src/app/bus/success/[bookingId]/page.tsx`
- `page /canceled/[type]/[id]` → `src/app/canceled/[type]/[id]/page.tsx`
- `page /cart` → `src/app/cart/page.tsx`
- `page /chat` → `src/app/chat/page.tsx`
- `page /chat/[chatId]` → `src/app/chat/[chatId]/page.tsx`
- `page /checkout` → `src/app/checkout/page.tsx`
- `page /contact` → `src/app/contact/page.tsx`
- `page /cookie-policy` → `src/app/cookie-policy/page.tsx`
- `page /creator` → `src/app/creator/page.tsx`
- `page /creator/analytics` → `src/app/creator/analytics/page.tsx`
- `page /creator/campaigns` → `src/app/creator/campaigns/page.tsx`
- `page /creator/collabs` → `src/app/creator/collabs/page.tsx`
- `page /creator/content` → `src/app/creator/content/page.tsx`
- `page /creator/dashboard` → `src/app/creator/dashboard/page.tsx`
- `page /creator/earnings` → `src/app/creator/earnings/page.tsx`
- `page /creator/growth` → `src/app/creator/growth/page.tsx`
- `page /creator/login` → `src/app/creator/login/page.tsx`
- `page /creator/profile` → `src/app/creator/profile/page.tsx`
- `page /creator/referrals` → `src/app/creator/referrals/page.tsx`
- `page /creator/rewards` → `src/app/creator/rewards/page.tsx`
- `page /creator/signup` → `src/app/creator/signup/page.tsx`
- `page /dispatch` → `src/app/dispatch/page.tsx`
- `page /dispatch/dashboard` → `src/app/dispatch/dashboard/page.tsx`
- `page /dispatch/history` → `src/app/dispatch/history/page.tsx`
- `page /dispatch/login` → `src/app/dispatch/login/page.tsx`
- `page /dispatch/messages` → `src/app/dispatch/messages/page.tsx`
- `page /dispatch/orders` → `src/app/dispatch/orders/page.tsx`
- `page /dispatch/radar` → `src/app/dispatch/radar/page.tsx`
- `page /dispatch/settings` → `src/app/dispatch/settings/page.tsx`
- `page /driver` → `src/app/driver/page.tsx`
- `page /driver/chats` → `src/app/driver/chats/page.tsx`
- `page /driver/dashboard` → `src/app/driver/dashboard/page.tsx`
- `page /driver/history` → `src/app/driver/history/page.tsx`
- `page /driver/login` → `src/app/driver/login/page.tsx`
- `page /driver/map` → `src/app/driver/map/page.tsx`
- `page /driver/onboarding` → `src/app/driver/onboarding/page.tsx`
- `page /driver/pending` → `src/app/driver/pending/page.tsx`
- `page /driver/profile` → `src/app/driver/profile/page.tsx`
- `page /driver/ride/[rideId]` → `src/app/driver/ride/[rideId]/page.tsx`
- `page /driver/ride/[rideId]/complete` → `src/app/driver/ride/[rideId]/complete/page.tsx`
- `page /driver/signup` → `src/app/driver/signup/page.tsx`
- `page /driver/signup/register` → `src/app/driver/signup/register/page.tsx`
- `page /driver/wallet` → `src/app/driver/wallet/page.tsx`
- `page /faq` → `src/app/faq/page.tsx`
- `page /food` → `src/app/food/page.tsx`
- `page /food/[restaurantId]` → `src/app/food/[restaurantId]/page.tsx`
- `page /food/track/[orderId]` → `src/app/food/track/[orderId]/page.tsx`
- `page /forgot-password` → `src/app/forgot-password/page.tsx`
- `page /handyman` → `src/app/handyman/page.tsx`
- `page /handyman/[proId]/portfolio` → `src/app/handyman/[proId]/portfolio/page.tsx`
- `page /handyman/chats` → `src/app/handyman/chats/page.tsx`
- `page /handyman/dashboard` → `src/app/handyman/dashboard/page.tsx`
- `page /handyman/history` → `src/app/handyman/history/page.tsx`
- `page /handyman/login` → `src/app/handyman/login/page.tsx`
- `page /handyman/mission/[jobId]` → `src/app/handyman/mission/[jobId]/page.tsx`
- `page /handyman/profile` → `src/app/handyman/profile/page.tsx`
- `page /handyman/signup` → `src/app/handyman/signup/page.tsx`
- `page /handyman/wallet` → `src/app/handyman/wallet/page.tsx`
- `page /history/[type]/[id]` → `src/app/history/[type]/[id]/page.tsx`
- `page /history/bus` → `src/app/history/bus/page.tsx`
- `page /history/bus/[bookingId]` → `src/app/history/bus/[bookingId]/page.tsx`
- `page /hotel` → `src/app/hotel/page.tsx`
- `page /hotel/bookings` → `src/app/hotel/bookings/page.tsx`
- `page /hotel/dashboard` → `src/app/hotel/dashboard/page.tsx`
- `page /hotel/login` → `src/app/hotel/login/page.tsx`
- `page /hotel/profile` → `src/app/hotel/profile/page.tsx`
- `page /hotel/reviews` → `src/app/hotel/reviews/page.tsx`
- `page /hotel/rooms` → `src/app/hotel/rooms/page.tsx`
- `page /hotel/signup` → `src/app/hotel/signup/page.tsx`
- `page /hotel/wallet` → `src/app/hotel/wallet/page.tsx`
- `page /hotels` → `src/app/hotels/page.tsx`
- `page /influencer/login` → `src/app/influencer/login/page.tsx`
- `page /launch` → `src/app/launch/page.tsx`
- `page /ledger` → `src/app/ledger/page.tsx`
- `page /ledger/dashboard` → `src/app/ledger/dashboard/page.tsx`
- `page /ledger/login` → `src/app/ledger/login/page.tsx`
- `page /ledger/partners` → `src/app/ledger/partners/page.tsx`
- `page /ledger/reports` → `src/app/ledger/reports/page.tsx`
- `page /ledger/settlements` → `src/app/ledger/settlements/page.tsx`
- `page /ledger/transactions` → `src/app/ledger/transactions/page.tsx`
- `page /ledger/users` → `src/app/ledger/users/page.tsx`
- `page /maintenance` → `src/app/maintenance/page.tsx`
- `page /marketing` → `src/app/marketing/page.tsx`
- `page /nanny` → `src/app/nanny/page.tsx`
- `page /nanny/[proId]/portfolio` → `src/app/nanny/[proId]/portfolio/page.tsx`
- `page /nanny/chats` → `src/app/nanny/chats/page.tsx`
- `page /nanny/dashboard` → `src/app/nanny/dashboard/page.tsx`
- `page /nanny/history` → `src/app/nanny/history/page.tsx`
- `page /nanny/insights` → `src/app/nanny/insights/page.tsx`
- `page /nanny/login` → `src/app/nanny/login/page.tsx`
- `page /nanny/mission/[missionId]` → `src/app/nanny/mission/[missionId]/page.tsx`
- `page /nanny/profile` → `src/app/nanny/profile/page.tsx`
- `page /nanny/signup` → `src/app/nanny/signup/page.tsx`
- `page /nanny/wallet` → `src/app/nanny/wallet/page.tsx`
- `page /notifications` → `src/app/notifications/page.tsx`
- `page /offers` → `src/app/offers/page.tsx`
- `page /page.tsx` → `src/app/page.tsx`
- `page /parcel` → `src/app/parcel/page.tsx`
- `page /parcel/[parcelId]` → `src/app/parcel/[parcelId]/page.tsx`
- `page /parcel/[parcelId]/complete` → `src/app/parcel/[parcelId]/complete/page.tsx`
- `page /parcel/history` → `src/app/parcel/history/page.tsx`
- `page /payout/request` → `src/app/payout/request/page.tsx`
- `page /privacy` → `src/app/privacy/page.tsx`
- `page /profile` → `src/app/profile/page.tsx`
- `page /profile/addresses` → `src/app/profile/addresses/page.tsx`
- `page /profile/edit` → `src/app/profile/edit/page.tsx`
- `page /profile/history` → `src/app/profile/history/page.tsx`
- `page /profile/notifications` → `src/app/profile/notifications/page.tsx`
- `page /profile/payment-methods` → `src/app/profile/payment-methods/page.tsx`
- `page /profile/preferences` → `src/app/profile/preferences/page.tsx`
- `page /profile/privacy` → `src/app/profile/privacy/page.tsx`
- `page /profile/review` → `src/app/profile/review/page.tsx`
- `page /profile/security` → `src/app/profile/security/page.tsx`
- `page /profile/settings` → `src/app/profile/settings/page.tsx`
- `page /profile/subscriptions` → `src/app/profile/subscriptions/page.tsx`
- `page /profile/support` → `src/app/profile/support/page.tsx`
- `page /profile/support/[ticketId]` → `src/app/profile/support/[ticketId]/page.tsx`
- `page /profile/support/new` → `src/app/profile/support/new/page.tsx`
- `page /profile/verify` → `src/app/profile/verify/page.tsx`
- `page /profile/wallet` → `src/app/profile/wallet/page.tsx`
- `page /profile/wallet/send` → `src/app/profile/wallet/send/page.tsx`
- `page /realty` → `src/app/realty/page.tsx`
- `page /ride` → `src/app/ride/page.tsx`
- `page /ride/[rideId]` → `src/app/ride/[rideId]/page.tsx`
- `page /ride/[rideId]/complete` → `src/app/ride/[rideId]/complete/page.tsx`
- `page /scan` → `src/app/scan/page.tsx`
- `page /service-unavailable` → `src/app/service-unavailable/page.tsx`
- `page /services` → `src/app/services/page.tsx`
- `page /services/bus` → `src/app/services/bus/page.tsx`
- `page /services/food` → `src/app/services/food/page.tsx`
- `page /services/handyman` → `src/app/services/handyman/page.tsx`
- `page /services/hotel` → `src/app/services/hotel/page.tsx`
- `page /services/nanny` → `src/app/services/nanny/page.tsx`
- `page /services/parcel` → `src/app/services/parcel/page.tsx`
- `page /services/rentals` → `src/app/services/rentals/page.tsx`
- `page /services/ride` → `src/app/services/ride/page.tsx`
- `page /services/travel` → `src/app/services/travel/page.tsx`
- `page /session-expired` → `src/app/session-expired/page.tsx`
- `page /settle/[type]/[id]` → `src/app/settle/[type]/[id]/page.tsx`
- `page /shop` → `src/app/shop/page.tsx`
- `page /shop/[shopId]` → `src/app/shop/[shopId]/page.tsx`
- `page /shop/dashboard` → `src/app/shop/dashboard/page.tsx`
- `page /shop/dashboard/categories` → `src/app/shop/dashboard/categories/page.tsx`
- `page /shop/dashboard/orders` → `src/app/shop/dashboard/orders/page.tsx`
- `page /shop/dashboard/preferences` → `src/app/shop/dashboard/preferences/page.tsx`
- `page /shop/dashboard/products` → `src/app/shop/dashboard/products/page.tsx`
- `page /shop/dashboard/profile` → `src/app/shop/dashboard/profile/page.tsx`
- `page /shop/dashboard/support` → `src/app/shop/dashboard/support/page.tsx`
- `page /shop/dashboard/upload` → `src/app/shop/dashboard/upload/page.tsx`
- `page /shop/dashboard/wallet` → `src/app/shop/dashboard/wallet/page.tsx`
- `page /shop/login` → `src/app/shop/login/page.tsx`
- `page /shop/signup` → `src/app/shop/signup/page.tsx`
- `page /staff/login` → `src/app/staff/login/page.tsx`
- `page /station/analytics` → `src/app/station/analytics/page.tsx`
- `page /station/bookings` → `src/app/station/bookings/page.tsx`
- `page /station/dashboard` → `src/app/station/dashboard/page.tsx`
- `page /station/login` → `src/app/station/login/page.tsx`
- `page /station/profile` → `src/app/station/profile/page.tsx`
- `page /station/scan` → `src/app/station/scan/page.tsx`
- `page /station/signup` → `src/app/station/signup/page.tsx`
- `page /station/trips` → `src/app/station/trips/page.tsx`
- `page /station/trips/[tripId]` → `src/app/station/trips/[tripId]/page.tsx`
- `page /station/trips/new` → `src/app/station/trips/new/page.tsx`
- `page /status` → `src/app/status/page.tsx`
- `page /store/login` → `src/app/store/login/page.tsx`
- `page /terms` → `src/app/terms/page.tsx`
- `page /track` → `src/app/track/page.tsx`
- `page /track/[parcelId]` → `src/app/track/[parcelId]/page.tsx`
- `page /travel` → `src/app/travel/page.tsx`
- `page /travel/hotel/[hotelId]` → `src/app/travel/hotel/[hotelId]/page.tsx`
- `page /trips/[tripId]` → `src/app/trips/[tripId]/page.tsx`
- `page /unauthorized` → `src/app/unauthorized/page.tsx`
- `page /user/dashboard` → `src/app/user/dashboard/page.tsx`
- `page /user/dashboard/bus/trips/[tripId]/book` → `src/app/user/dashboard/bus/trips/[tripId]/book/page.tsx`
- `page /user/login` → `src/app/user/login/page.tsx`
- `page /user/signup` → `src/app/user/signup/page.tsx`
- `page /vendor` → `src/app/vendor/page.tsx`
- `page /vendor/dashboard` → `src/app/vendor/dashboard/page.tsx`
- `page /vendor/login` → `src/app/vendor/login/page.tsx`
- `page /vendor/menu` → `src/app/vendor/menu/page.tsx`
- `page /vendor/orders` → `src/app/vendor/orders/page.tsx`
- `page /vendor/payouts` → `src/app/vendor/payouts/page.tsx`
- `page /vendor/profile` → `src/app/vendor/profile/page.tsx`
- `page /vendor/reports/orders` → `src/app/vendor/reports/orders/page.tsx`
- `page /vendor/reviews` → `src/app/vendor/reviews/page.tsx`
- `page /vendor/signup` → `src/app/vendor/signup/page.tsx`
- `page /vendor/wallet` → `src/app/vendor/wallet/page.tsx`
- `page /verify-email` → `src/app/verify-email/page.tsx`
- `page /verify/ticket/[ticketId]` → `src/app/verify/ticket/[ticketId]/page.tsx`

## 6. Data stores

### Firestore / Supabase collections referenced in code

**firestore** (111): accountants, addresses, admin_logs, admins, agencies, agencyInvites, agents, ai_templates, analytics, app_config, app_remote_config, app_screen_config, assets, audit_logs, audits, auth_sessions, aviators, blog_posts, broadcast_notifications, bus, chat_logs, chats, commissions, counters, creators, cron_jobs, databases, delivery_agents, destinations, dispatch, dispatch_logs, driver_locations, driver_requests, drivers, elyft_messages, elyft_threads, email_logs, env_config, events, executions, faqs, fleet, flights, foodOrders, food_orders, handyman_jobs, handymen, hotel_bookings, hotels, incidents, influencers, jarvis_logs, jarvis_metrics, jarvis_users, maids, menu, messages, nannies, nanny_jobs, notification_logs, otp_verifications, parcels, partners, payment_methods, payment_requests, payments, payout_requests, payouts, platform_fees, profiles, promo_codes, promo_usage, proximity, replies, reviews, ride_subscriptions, riders, rides, roles, rooms, scheduled_notifications, service_requests, settings, shop_categories, shop_orders, shop_products, shops, stations, sub_agents, subscription_plans, supermarkets, support_tickets, system, system/settings/proximity, system_assets, testimonials, ticketAuditLogs, transactions, travel_deals, trips, user_documents, users, vendors, wa_campaigns, wa_conversations, wa_dead_letter, wallets, webhook_logs, whatsapp_bookings, whatsapp_messages, whatsapp_templates

**supabase** (25): admin_profiles, app_settings, audit_logs, auth_sessions, bus_bookings, bus_trips, device_tokens, email_campaigns, email_config, email_logs, email_templates, jarvis_chat_logs, jarvis_logs, jarvis_users, live_locations, notifications, profiles, rides, system_assets, user_documents, wa_dead_letter, wallet_transactions, wallets, whatsapp_contacts, whatsapp_messages

### Supabase migrations

- scripts/010_rls_helpers.sql
- scripts/011_rls_policies.sql
- scripts/012_storage_rls.sql
- scripts/full-schema-v2.sql
- scripts/init-db.sql
- scripts/supabase-schema.sql
- supabase/create-buckets.sql
- supabase/migrations/001_schema.sql
- supabase/migrations/002_rls.sql
- supabase/migrations/003_wallet_rpc.sql
- supabase/migrations/004_maid_profiles_bookings.sql
- supabase/migrations/009_must_change_password.sql
- supabase/migrations/20260605_auth_jwt_role_hook.sql
- supabase/migrations/20260607_geo_functions.sql
- supabase/migrations/20260607_geo_services.sql
- supabase/migrations/20260607_live_locations_v2.sql
- supabase/migrations/20260607_rls_policies.sql
- supabase/schema.sql

## 7. Auth model

- **v1 (Firebase session cookie)**: `src/lib/session-jwt.ts` + `src/app/api/auth/session/route.ts` + edge middleware `src/middleware.ts`
- **v2 (bcrypt + tokens)**: `src/lib/auth/` + `src/app/api/v2/auth/*`
- **Role gate**: `mustChangePassword` flag redirects to `/admin/change-password`

## 8. Key libraries

- @firebase/app
- @firebase/auth
- @firebase/database
- @firebase/firestore
- @genkit-ai/google-genai
- @hachther/mesomb
- @hookform/resolvers/zod
- @radix-ui/react-accordion
- @radix-ui/react-alert-dialog
- @radix-ui/react-avatar
- @radix-ui/react-checkbox
- @radix-ui/react-collapsible
- @radix-ui/react-dialog
- @radix-ui/react-dropdown-menu
- @radix-ui/react-label
- @radix-ui/react-menubar
- @radix-ui/react-popover
- @radix-ui/react-progress
- @radix-ui/react-radio-group
- @radix-ui/react-scroll-area
- @radix-ui/react-select
- @radix-ui/react-separator
- @radix-ui/react-slider
- @radix-ui/react-slot
- @radix-ui/react-switch
- @radix-ui/react-tabs
- @radix-ui/react-toast
- @radix-ui/react-tooltip
- @radix-ui/react-visually-hidden
- @react-email/components
- @react-google-maps/api
- @react-native-async-storage/async-storage
- @supabase/supabase-js
- @tanstack/react-table
- asyncio
- base64
- bcryptjs
- bridge
- bridge.formatter
- bridge.main
- bridge.meta_api
- bridge.role_detector
- bridge.session
- bridge.voice
- bridge.webhook
- bullmq
- celery
- class-variance-authority
- clsx
- contextlib
- cors
- crypto
- date-fns
- datetime
- dotenv
- dotenv/config
- embla-carousel-autoplay
- embla-carousel-react
- expo-haptics
- expo-image
- expo-linear-gradient
- expo-location
- expo-notifications
- expo-router
- expo-splash-screen
- expo-status-bar
- expo-task-manager
- express
- fastapi
- fastapi.responses
- fastapi.testclient
- firebase-admin
- firebase-admin/app
- firebase-admin/auth
- firebase-admin/firestore
- firebase-admin/messaging
- firebase/app
- firebase/auth
- firebase/database
- firebase/firestore
- firebase/messaging
- firebase/storage
- form-data
- framer-motion
- fs
- genkit
- glob
- http
- https://deno.land/std@0.168.0/http/server.ts
- https://esm.sh/@supabase/supabase-js@2
- httpx
- idb
- ioredis
- jarvis.agent
- jose
- jose/jwt/sign
- jose/jwt/verify
- json
- kokoro
- logging
- lucide-react
- mailgun.js
- nanoid
- next
- next-themes
- next/cache
- next/dynamic
- next/font/google
- next/head
- next/headers
- next/image
- next/link
- next/navigation
- next/og
- next/script
- next/server
- os
- path
- pathlib
- pg
- pytest
- qrcode
- rate-limiter-flexible
- re
- react
- react-day-picker
- react-hook-form
- react-native
- react-native-gesture-handler
- react-native-qrcode-svg
- react-native-safe-area-context
- recharts
- redis.asyncio
- skills
- socket.io
- socket.io-client
- soundfile
- tailwind-merge
- tailwindcss
- tailwindcss-animate
- tempfile
- typing
- unittest.mock
- uuid
- whisper
- ws
- zod
- zustand
