# EataLyft Technologies — Architecture Reference

> **Stack**: Next.js 15 (App Router) · Firebase Auth + Firestore · Supabase (payments only) · Socket.IO · Expo/React Native

---

## 1. Auth System

### Primary Auth — Firebase + Custom Session JWT
Every user authenticates via **Firebase Auth** (email/password or phone OTP). After Firebase confirms identity, the server mints a custom **HS256 session JWT** stored as an HTTP-only cookie (`__eatalyft_session`).

```
Client                  Server
  │  Firebase login        │
  │ ──────────────────►   │  (Firebase Auth SDK)
  │  idToken               │
  │ ──POST /api/auth/session──► Verify idToken via Firebase Admin SDK
  │                        │  Mint HS256 JWT (uid, role, mustChangePassword)
  │ ◄── Set-Cookie: __eatalyft_session (httpOnly, secure) ──
  │
  │  Subsequent requests   │
  │ ──────────────────────► Middleware verifies JWT at edge (jose)
```

**Key files:**
- `src/lib/session-jwt.ts` — JWT mint/verify, cookie attributes
- `src/middleware.ts` — Edge middleware (verifies every protected request)
- `src/app/api/auth/session/route.ts` — Mints cookie after Firebase login

### Scalable Auth v2 (`src/lib/auth/`)
A parallel v2 auth layer uses bcrypt-hashed passwords stored in Firestore role collections (`riders`, `drivers`, `admins`, etc.) and issues its own access + refresh tokens (HS256, signed with `AUTH_TOKEN_SECRET`). It coexists with Firebase Auth — both are active.

**Endpoints:** `POST /api/v2/auth/signup|login|refresh|logout`, `GET /api/v2/auth/me`

### must_change_password Gate
When a Firestore admin doc has `mustChangePassword: true`, the session JWT carries that flag. The middleware detects it and redirects every request to `/admin/change-password` until cleared.

```
POST /api/admin/clear-password-flag  ← clears flag after change
```

---

## 2. Middleware (`src/middleware.ts`)

Runs at the **edge** on every request. Responsibilities:

| Step | Action |
|------|--------|
| 1 | Passthrough: public paths, static assets, login pages, `/api/*` |
| 2 | Bail if `SESSION_JWT_SECRET` not configured |
| 3 | Bail if path is not protected (`isProtectedPath()`) |
| 4 | Verify `__eatalyft_session` cookie |
| 5 | If `mustChangePassword` → redirect to `/admin/change-password` |
| 6 | If expired/invalid → redirect to role login (clears stale cookie) |
| 7 | If absent → redirect to role login with `?redirect=<path>` |
| 8 | Valid session → pass through with `Cache-Control: no-store` |

**Login redirect preservation:** unauthenticated hits on protected paths append `?redirect=<path>` to the login URL. Login pages read this param and redirect back after successful auth.

---

## 3. Firestore Collections

| Collection | Purpose |
|---|---|
| `admins` | Admin/super-admin profiles; `mustChangePassword` flag lives here |
| `users` | Shared user index (all roles) |
| `riders` | Customer profiles (v2 auth) |
| `drivers` | Driver profiles |
| `delivery_agents` | Parcel agent profiles |
| `handymen` | Home-services profiles |
| `wallets` | One doc per uid — balance + transactions |
| `auth_sessions` | v2 refresh token store |
| `user_index` | Fast email/phone → uid+role lookup |
| `app_remote_config` | Remote config pushed to mobile apps (feature flags, fares, banners) |
| `app_screen_config` | Per-app screen visibility and sort order |
| `system/settings/*` | Platform-wide settings (SEO, email, etc.) |

### app_remote_config document shape
```json
{
  "configKey": "feature_flags",
  "configValue": { "new_chat_ui": false, "parcel_v2": true },
  "targetApps": ["user", "driver", "agent", "vendor"],
  "targetRoles": [],
  "isActive": true,
  "description": "Feature toggles",
  "updatedBy": "<uid>",
  "updatedAt": "<timestamp>",
  "createdAt": "<timestamp>"
}
```

### app_screen_config document shape
```json
{
  "app": "user",
  "screenKey": "home",
  "label": "Home",
  "isVisible": true,
  "sortOrder": 0,
  "icon": "Home",
  "updatedBy": "<uid>",
  "updatedAt": "<timestamp>"
}
```
Document ID convention: `<app>_<screenKey>` (e.g. `user_home`).

---

## 4. Supabase (Payments Only)

Supabase is **not used for auth**. It is used exclusively for:
- Payment sync (MeSomb/EataPay transactions)
- Mailgun configuration storage (`mailgun_api_key`, `mailgun_domain`, etc.)

**Critical rules:**
- Every Supabase client must set `persistSession: false`
- Never call `.auth.*` on any Supabase client
- Mobile apps never call Supabase directly — all writes go through Next.js API routes

---

## 5. API Routes

### Public (no session required)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/app-config` | Remote config for mobile apps (`?app=&role=`) |
| POST | `/api/auth/session` | Mint session cookie after Firebase login |
| DELETE | `/api/auth/session` | Clear session cookie (logout) |
| POST | `/api/v2/auth/signup\|login\|refresh\|logout` | v2 auth endpoints |

### Admin (requires valid session + admin role)
| Method | Path | Description |
|--------|------|-------------|
| GET/PATCH/DELETE | `/api/admin/app-config` | Remote config CRUD |
| GET/PATCH/POST | `/api/admin/app-screens` | App screen config CRUD |
| POST | `/api/admin/seed-app-config` | Seed default configs (idempotent) |
| POST | `/api/admin/bootstrap` | One-time superadmin provisioning |
| POST | `/api/admin/clear-password-flag` | Clear mustChangePassword |
| GET | `/api/admin/health-check` | System health |
| GET | `/api/admin/env-vars` | List env var status |

---

## 6. Remote App Config System

Mobile apps call `GET /api/app-config?app=<appType>&role=<role>` on launch. The response is cached for 60 seconds.

### Default Config Keys

| Key | Description |
|-----|-------------|
| `maintenance_mode` | `{enabled, message}` — blocks app if enabled |
| `feature_flags` | Key→boolean toggles for in-progress features |
| `app_banner` | `{show, text, color, url}` — promotional banner |
| `min_app_version` | `{user, driver, agent, vendor}` — force-update gate |
| `support_contact` | `{phone, whatsapp}` — overrides hardcoded support links |
| `ride_config` | `{base_fare, per_km, currency}` — fare computation |
| `delivery_config` | `{min_order, delivery_fee_base}` — delivery settings |

### Admin UI
- `/admin/app-config` — Manage all config keys with section-based UI
- `/admin/app-screens` — Control screen visibility and ordering per app

### Mobile Boot Sequence
```
1. Show splash screen
2. Check Firebase Auth session → if absent → login screen
3. POST /api/auth/session to mint cookie
4. GET /api/app-config?app=<type>&role=<role>
5. Check maintenance_mode → block app if enabled
6. Check min_app_version → show force-update if below minimum
7. GET /api/admin/app-screens (via admin route or public endpoint per app)
8. Apply screen config to navigation
9. Hide splash → show app
```

---

## 7. Real-time Communication

A standalone **Socket.IO server** (`npm run websocket`) handles:
- Live ride/parcel tracking (GPS updates from driver app)
- Order status changes
- WhatsApp CRM inbox updates (`wa:message:new`, `wa:message:status`)
- Admin activity feed

WebSocket events flow: `Mobile → Socket.IO server → Next.js (via socket-context) → Client`

---

## 8. External Services

| Service | Purpose | Notes |
|---------|---------|-------|
| Firebase Auth | Primary user authentication | All roles |
| Firestore | Primary database | Real-time, rules-based |
| Firebase Admin SDK | Server-side auth + Firestore | Never import in client code |
| Supabase | Payment sync + email config | `persistSession: false` always |
| MeSomb | Mobile money payments (XAF) | All monetary values are integers |
| Mailgun | Transactional email | Config stored in Supabase |
| Meta WhatsApp Cloud API | All WhatsApp notifications | `src/lib/meta-whatsapp.ts` |
| Google Maps | Maps, routing, geocoding | |
| AWS S3 | File storage | |
| Google Genkit / Gemini | AI chat (Elyft AI) | |

---

## 9. Deployment

- **Web**: Vercel (Next.js 15) — `npm run build`
- **WebSocket**: Standalone Node.js (`npm run websocket`) — must bind to `0.0.0.0`
- **Mobile**: Expo EAS Build (4 apps: User, Driver, Agent, Vendor)
- **Subdomains**: `admin.eatalyft.cm` → `/admin`, `agency.eatalyft.cm` → `/agency`, etc. (rewritten in middleware)

---

## 10. Security Rules

1. Firebase Admin SDK is **server-side only** — never imported in client components or mobile code
2. `__eatalyft_session` is **HTTP-only** — never accessible from JavaScript
3. All monetary values in **XAF (integers, no decimals)**
4. Session token rotation: each v2 refresh token is single-use
5. `mustChangePassword` gate forces password reset before any dashboard access
6. Passwords hashed with bcrypt (cost factor 12) — never stored in plaintext
7. Homepage `/` must **never redirect** — always accessible regardless of auth state
