# EataLyft — Runtime Flows

End-to-end flows reconstructed from static analysis. Mark confidence per step; verify against runtime logs when investigating.

## 1. Application startup

1. `npm run dev` → `server/dev-server.js` → Next.js dev server (port 5000).
2. `npm run websocket` → `server/websocket.ts` → Socket.IO engine on port 3001 (env `PORT`), serving `/health`, `/internal/*` endpoints (guarded by `WEBSOCKET_SECRET`).
3. Next.js middleware (`src/middleware.ts`) runs at the edge on every request; verifies `__eatalyft_session` cookie with `SESSION_JWT_SECRET`; redirects unauthenticated users to role-specific login pages.
4. Redis (ioredis) is optional at boot (`isRedisConfigured`); queues (BullMQ) defined in `src/lib/redis/queues.ts`.

## 2. Authentication

### Firebase session (v1)
1. Client signs in via Firebase Auth SDK → `POST /api/auth/session` with `idToken`.
2. Route handler (`src/app/api/auth/session/route.ts`) verifies the token with Firebase Admin, resolves role (claims → Firestore collections → `users`), mints HS256 JWT via `signSession` (`src/lib/session-jwt.ts`).
3. JWT stored as HTTP-only cookie `__eatalyft_session`; middleware verifies on subsequent requests.
4. If `mustChangePassword` → middleware redirects to `/admin/change-password`; `POST /api/admin/clear-password-flag` clears it.

### v2 auth (bcrypt, Firestore role collections)
1. `POST /api/v2/auth/signup|login` → `src/lib/auth/` validates password against Firestore collection (`riders`, `drivers`, …), issues access+refresh tokens (HS256, `AUTH_TOKEN_SECRET`).
2. `POST /api/v2/auth/refresh` rotates single-use refresh tokens stored in `auth_sessions` collection.

## 3. Ride request flow (customer → driver)

1. Mobile/customer (`mobile/customer/app/ride/`) → `POST /api/rides/request` (`src/app/api/rides/request/route.ts`).
2. Handler computes fare (`src/lib/fare.ts`), creates Firestore `rides` doc, enqueues nearby-driver notification (Redis pub/sub + Socket.IO).
3. Socket.IO: driver receives `ride_request` in role room; `POST /api/rides/accept` → driver room `user:{uid}`; customer sees `ride_accept`.
4. `rides/start|arrived|complete|cancel` update the Firestore doc; `rides/complete` triggers payment settlement (`src/lib/payment.ts`, MeSomb).

## 4. Payment flow (MeSomb)

1. `POST /api/payments/initiate` → creates `payment_requests/{id}` + `transactions/{id}` (includes 2% protocol fee).
2. Calls payment microservice `POST {MESOMB_PAYMENT_MICROSERVICE_URL}/api/payments/collect` → user gets USSD prompt.
3. Microservice (`mesomb-microservice/src/index.js`) receives webhook → writes `SUCCESS/FAILED` back to Firestore (`payment_requests` / `transactions`).
4. `POST /api/webhook/mesomb` + `POST /api/mesomb/callback` handle webhook delivery; wallet credit is atomic (`src/lib/wallets.ts`).

## 5. Background jobs (BullMQ / Redis)

Queues defined in `src/lib/redis/queues.ts`; jobs include notifications, geo matching (`src/lib/redis/services/*`), invalidation (`src/lib/redis/invalidation.ts`).
Redis also backs session store, rate limiting (`auth-rate-limiter.ts`, `rate-limiter-flexible`), and cache (`withCache`).

## 6. Real-time messaging (Socket.IO)

- Clients `register` with `{userId, role}` → join role room + `user:{uid}`.
- `location:update` broadcasts GPS to `admin`, `dispatch`, `tracking:{userId}` rooms (1 Hz throttle).
- Job events (`job:accepted`, `job:rejected`, `delivery_accepted` …) relay to `admin_event` / `dispatch_event`.
- Chat: `chat:join`/`chat:leave`/`chat:message` per chat room; notifications to `user:{recipientId}`.
- Internal HTTP bridge: `POST /internal/emit` (room/user/proximity/global), `GET /internal/nearby-drivers`, `GET /internal/stats` — all guarded by `x-ws-secret`.

## 7. WhatsApp integration

- `src/lib/meta-whatsapp.ts` — Meta Cloud API message sending; `src/lib/whatsapp/` — templates, contacts, triggers; `src/lib/waha.ts` — WAHA bridge.
- Webhooks: `POST /api/webhooks/whatsapp`, `POST /api/whatsapp/meta-webhook`, `POST /api/webhook/waha`.
- CRM inbox: `src/lib/whatsapp-crm.ts` + `src/app/api/whatsapp/conversations/*`.

## 8. Error paths

- Middleware failures → redirect to role login with `?redirect=…`; session expiry → `/session-expired`.
- API handlers return structured `{ error, detail }` JSON; `src/lib/error-logger.ts` and `src/lib/server-logger.ts` capture server-side errors.
- Maintenance mode / min app version gating via `GET /api/app-config` (cached 60 s).
