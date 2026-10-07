# Admin Panel Guide

Base URL: `/admin` (maps from `admin.eatalyft.cm` in production)

---

## Access & Roles

| Role | Access Level |
|------|-------------|
| `super_admin` | Full access — all sections including raw config editor |
| `admin` | Most sections except destructive actions |
| `accountant` | Ledger/financial sections only |
| `dispatch` | Dispatch center only |

---

## Sections

### Dashboard (`/admin/dashboard`)
Overview of platform metrics: active rides, orders, agents online, revenue today. Real-time via Firestore subscriptions.

### User Management (`/admin/management/users`)
- Search users by email, phone, name
- View profile, wallet, order history
- Suspend / reactivate accounts
- Change role

### Fleet & Agents
- **Pilots** (`/admin/management/drivers`) — driver profiles, KYC, online status
- **Agents** (`/admin/management/delivery-agents`) — delivery agents, zone assignments
- **Dispatchers** (`/admin/management/dispatchers`) — dispatch role management

### Vendor Management (`/admin/management/vendors`)
- View all vendor stores
- Approve / reject KYC
- Toggle store availability

### Financial
- **Ledger** (`/ledger/dashboard`) — accountant view
- **Wallet** — balance overview per user
- **Payments** (`/admin/payments`) — payment gateway console (Providers/Routing/Webhooks/Attempts/Cards/Fees tabs)

### Remote App Config (`/admin/app-config`)
Push settings to all mobile apps without a new release.

**How to change feature flags:**
1. Open "Feature Flags" section
2. Toggle the flag switch
3. Click "Save & Publish"
4. Mobile apps pick up the change on next launch (60s cache)

**How to push a banner:**
1. Open "Promotional Banner" section
2. Enable "Show banner" toggle
3. Enter banner text, color, and optional link URL
4. Click "Save & Publish"

**How to enable maintenance mode:**
1. Open "Maintenance Mode" section
2. Enter a user-facing message
3. Enable "Enable maintenance mode" toggle
4. Click "Save & Publish" — app will immediately show maintenance screen

**How to update pricing:**
1. Open "Ride Pricing" or "Delivery Config" section
2. Update fare values (all amounts in XAF, integers)
3. Click "Save & Publish"

**Advanced (superadmin only):**
Use the "Raw Config Editor" to set arbitrary JSON config keys.

**Seed defaults:**
Click "Seed Default Configs" to populate Firestore with all default config keys (idempotent — safe to run multiple times).

### App Screen Manager (`/admin/app-screens`)
Control which screens appear in each mobile app and in what order.

**How to reorder screens:**
1. Select the app (User / Driver / Agent / Vendor)
2. Use the ▲ ▼ buttons to reorder
3. Click "Save All"

**How to hide a screen:**
1. Toggle the visibility switch off
2. Click "Save All"
3. Mobile app hides the screen on next launch

**How to rename a screen:**
1. Edit the label field
2. Click "Save All"

### System Settings
- **Modules Control** (`/admin/settings/modules`) — enable/disable platform features
- **Env Manager** (`/admin/settings/env-manager`) — view/set environment variables
- **System Health** (`/admin/settings/health`) — uptime, latency, service checks
- **Incidents** (`/admin/settings/incidents`) — report and manage incidents
- **Email Control** (`/admin/settings/email`) — Mailgun configuration

### WhatsApp CRM (`/admin/whatsapp/crm`)
Two-column CRM inbox. Conversations persisted to Firestore (`wa_conversations/{wa_id}`). Real-time updates via Socket.IO.

---

## How to Create a New Admin

1. Go to **Fleet & Commerce → Users**
2. Search for the user's email
3. Click their profile → Change Role → select `admin`
4. Or use the bootstrap script for the first superadmin:
   ```bash
   npm run seed:admin
   ```
   Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` env vars to customize.

## How to Deactivate an Account

1. Go to the user's profile
2. Click "Suspend Account"
3. The user's session cookie is invalidated on next request.

---

## Seed & Bootstrap

### First-time superadmin setup
```bash
SEED_ADMIN_EMAIL=you@eatalyft.cm \
SEED_ADMIN_PASSWORD=YourStrongPassword! \
npm run seed:admin
```

This creates the Firebase Auth user + Firestore `admins` doc with `mustChangePassword: true`. The admin must set a new password on first login.

### Seed default remote configs
Via admin UI: `/admin/app-config` → "Seed Default Configs" button  
Via API: `POST /api/admin/seed-app-config` (requires admin session)
