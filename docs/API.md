# EataLyft API Reference

Base URL: `https://eatalyft.cm` (production) | `http://localhost:3000` (dev)

All protected endpoints require a valid `__eatalyft_session` HTTP-only cookie (obtained via `POST /api/auth/session`).

---

## Auth

### POST /api/auth/session
Mints the session cookie after Firebase login.

**Auth:** None (pre-auth)  
**Body:**
```json
{ "idToken": "<Firebase ID token>" }
```
**Response (200):**
```json
{ "role": "admin", "uid": "<uid>", "mustChangePassword": false }
```
**Errors:** 401 (invalid token), 403 (role not allowed for this panel)

---

### DELETE /api/auth/session
Clears the session cookie (logout).

**Auth:** None required (cookie is cleared server-side)  
**Response (200):** `{ "success": true }`

---

### GET /api/auth/me
Returns current user profile from Firestore.

**Auth:** Session cookie required  
**Response (200):**
```json
{ "user": { "uid": "", "role": "", "email": "", "mustChangePassword": false } }
```

---

## Remote App Config

### GET /api/app-config
Returns merged remote config for a mobile app. Called on launch. Cached 60s.

**Auth:** None required  
**Query params:** `?app=user|driver|agent|vendor&role=<role>`  
**Response (200):**
```json
{
  "configs": {
    "maintenance_mode": { "enabled": false, "message": "..." },
    "feature_flags": { "new_chat_ui": false },
    "app_banner": { "show": false, "text": "", "color": "#E53935", "url": "" },
    "min_app_version": { "user": "1.0.0" },
    "support_contact": { "phone": "+237...", "whatsapp": "+237..." },
    "ride_config": { "base_fare": 500, "per_km": 150, "currency": "XAF" },
    "delivery_config": { "min_order": 1000, "delivery_fee_base": 500 }
  },
  "fetchedAt": "2025-01-01T00:00:00.000Z"
}
```

---

### GET /api/admin/app-config
Returns all remote config entries from Firestore.

**Auth:** Admin session required  
**Response (200):** `{ "configs": [{ "id": "", "configKey": "", "configValue": {}, ... }] }`

---

### PATCH /api/admin/app-config
Upsert a config key. Changes are immediately live.

**Auth:** Admin session required  
**Body:**
```json
{
  "configKey": "feature_flags",
  "configValue": { "new_chat_ui": true },
  "targetApps": ["user", "driver"],
  "targetRoles": [],
  "description": "Optional description",
  "isActive": true
}
```
**Response (200):** `{ "success": true, "configKey": "feature_flags" }`

---

### DELETE /api/admin/app-config?key=<configKey>
Soft-deletes a config key (sets `isActive: false`).

**Auth:** Admin session required  
**Response (200):** `{ "success": true }`

---

### POST /api/admin/seed-app-config
Seeds all default config keys and screen configs. Idempotent — skips existing keys.

**Auth:** Admin session required  
**Response (200):**
```json
{ "success": true, "seededConfigs": 7, "seededScreens": 18, "message": "..." }
```

---

## App Screen Config

### GET /api/admin/app-screens?app=<appType>
Returns screen config for one app, sorted by `sortOrder`.

**Auth:** Admin session required  
**Response (200):**
```json
{
  "screens": [
    { "id": "user_home", "app": "user", "screenKey": "home", "label": "Home", "isVisible": true, "sortOrder": 0, "icon": "Home" }
  ]
}
```

---

### PATCH /api/admin/app-screens
Update a single screen config.

**Auth:** Admin session required  
**Body:**
```json
{ "app": "user", "screenKey": "home", "label": "Home", "isVisible": true, "sortOrder": 0, "icon": "Home" }
```
**Response (200):** `{ "success": true, "id": "user_home" }`

---

### POST /api/admin/app-screens
Bulk update screen configs (used for reorder + visibility changes).

**Auth:** Admin session required  
**Body:** Array of screen config objects  
**Response (200):** `{ "success": true, "updated": 5 }`

---

## Admin

### POST /api/admin/bootstrap
One-time superadmin provisioning. Protected by `ADMIN_BOOTSTRAP_SECRET` env var.

**Auth:** `x-bootstrap-secret` header or `{ "secret": "" }` body  
**Response (200):** `{ "success": true, "message": "Super admin bootstrapped successfully." }`

---

### POST /api/admin/clear-password-flag
Clears `mustChangePassword` flag after admin changes password.

**Auth:** Admin session required  
**Response (200):** `{ "success": true }`

---

### GET /api/admin/health-check
Returns system health status.

**Auth:** Admin session required  
**Response (200):**
```json
{ "status": "ok", "firebase": "connected", "supabase": "connected", "timestamp": "" }
```

---

## Error Shape

All API errors follow this shape:
```json
{ "success": false, "message": "Human-readable error", "code": "OPTIONAL_ERROR_CODE" }
```

Common HTTP status codes:
- `400` — Bad request / missing params
- `401` — Unauthenticated
- `403` — Forbidden (wrong role)
- `503` — Service unavailable (Firebase/DB offline)
