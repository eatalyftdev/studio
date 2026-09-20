# PANELS-AUDIT.md — Every panel, route, role → new structure mapping

> Phase 0 deliverable. Source: `src/app/*/layout.tsx` role guards, `**/page.tsx` inventory,
> `src/components/*/*-sidebar.tsx` / `*-nav.tsx`. Nothing is deleted: existing URLs stay
> stable; the regroup only relabels sidebar groups. Merged duplicates 301-redirect.

## Panel inventory (shell today → target)

| Panel | Prefix | Roles (layout guard) | Shell today | Target |
|---|---|---|---|---|
| Admin / Ops Terminal | `/admin` | admin, superadmin (`useAdmin`) | `SidebarProvider` + inline `menuGroups` + `AdminTopHeader` | `PanelShell` + `admin` nav config (Phase 2/3) |
| Agency portal | `/agency` | agency_manager, sub_agent, agency (+admin) | `AgencySidebar` + `agency-nav` (mobile) | `PanelShell` + `agency` config |
| Station terminal | `/station` | sub_agent only | none (per-page `StationNav` pill) | `PanelShell` + `station` config |
| Delivery Agent app | `/agent` | delivery_agents doc + active | custom dark aside + bottom pill | `PanelShell` + `agent` config |
| Pilot (driver) app | `/driver` | drivers doc + active | custom dark aside + bottom pill | `PanelShell` + `driver` config |
| Vendor portal | `/vendor` | vendors doc | `VendorSidebar` / `VendorNav` | `PanelShell` + `vendor` config |
| Esse Shop merchant | `/shop/dashboard` | shop (`useRequireRole`) | custom fixed sidebar + topbar | `PanelShell` + `shop` config |
| Dispatch command | `/dispatch` | dispatch, dispatcher (+admin) | `DispatchSidebar` / `DispatchNav` | `PanelShell` + `dispatch` config |
| Ledger (accountant) | `/ledger` | accountant (+admin) | `LedgerSidebar` / `LedgerNav` | `PanelShell` + `ledger` config |
| Hotel manager | `/hotel` | hotel, hotel_manager (+admin) | `HotelSidebar` / `HotelNav` | `PanelShell` + `hotel` config |
| Handyman pro | `/handyman` | handyman (+admin) | `HandymanSidebar` / `HandymanNav` | `PanelShell` + `handyman` config |
| Nanny pro | `/nanny` | nanny (+admin) | `NannySidebar` / `NannyNav` | `PanelShell` + `nanny` config |
| Creator studio | `/creator` | creator, influencer | `PortalSidebar` / `PortalMobileNav` | `PanelShell` + `creator` config |
| Customer app | `/user`, `/profile` | customer (page-level) | root + `BottomNav` | keep `BottomNav`; `PanelShell` not applied (consumer app, not a panel) |
| Staff / Store | `/staff`, `/store` | login only, **no panel exists** | root only | no shell until panels are built |

## Admin pages → new groups (Section 3 mapping, URLs unchanged)

### OVERVIEW — Dashboard, Live Activity, Reports & Analytics
| Page (route) | Today | New home |
|---|---|---|
| `/admin/dashboard` | Fleet & Commerce area | OVERVIEW · Dashboard |
| `/admin/tracking` (live tracking debugger) | ungrouped top-level | OVERVIEW · Live Activity |
| `/admin/analytics/bus` | Core Infrastructure | OVERVIEW · Reports & Analytics (first analytics page; per-vertical reports attach here as built) |

### USERS & ACCESS
| Page | Today |
|---|---|
| `/admin/management/users` (+`[userId]/edit`, `[userId]/wallet`) | Fleet & Commerce |
| `/admin/management/roles` (RBAC matrix UI — extend) | Access Control |
| `/admin/management/admins` (Admin Team) | Access Control |
| `/admin/kyc` (KYC Verification) | top-level |
| `/admin/security/deleted-accounts` (**NEW**, `deleted_accounts:view`, every view audited) | — |
| `/admin/security/sessions` (**NEW**, Sessions & Devices) | — |

### MONEY & FINTECH
| Page | Today |
|---|---|
| `/admin/management/transactions` | Comm & Finance |
| `/admin/management/…` ledger views | Comm & Finance |
| `/admin/management/wallets` (**NEW** — per-currency balances via `/api/wallet/balances` shape) | — |
| `/admin/fintech/transfers` (**NEW** — `transactions` type transfer/topup) | — |
| `/admin/fintech/refunds` (**NEW** — refunds & disputes queue) | — |
| `/admin/management/payouts`, `/admin/ledger…` withdrawals/payouts | Comm & Finance |
| `/admin/fintech/reconciliation` (**NEW** — totals from `transactions`) | — |
| `/admin/fintech/fees` (**NEW** — Fees & Limits, reads `fx_margins` + app settings) | — |

### PAYMENTS & CARDS
| Page | Today |
|---|---|
| `/admin/settings/payments` (Payment Gateway) | Core Infra → providers summary (kept) |
| `/admin/payments/providers` (**NEW** — priority, health via `/api/health/payments`, failover) | — |
| `/admin/payments/routing` (**NEW** — Routing Rules CRUD) | — |
| `/admin/payments/cards` (**NEW** — Card Issuing status; honest not-connected state until issuer is wired) | — |
| `/admin/payments/webhooks` (**NEW** — Webhooks Log from `webhook_events`) | — |

### CURRENCIES & FX
| Page | Today |
|---|---|
| `/admin/currencies` (console: board, overrides, margins, catalog, history) | Comm & Finance → own group |
| `/admin/currencies/rates` (**NEW** — Exchange Rates detail; deep-links board row) | — |
| `/admin/currencies/margins` (**NEW** — FX Margins manager; same API as console tab) | — |
| `/admin/currencies/providers` (**NEW** — Rate Providers health: ecb/beac readiness, last fetch) | — |
| `/admin/currencies/countries` (**NEW** — Country-Currency Map editor) | — |

### PRODUCTS & SERVICES
Gift Cards (`/gift-cards` admin? verify on build — create/redeem/inventory), eSIM, Games, House Listings (`/admin/management/properties` approvals), Flights, Bus Tickets, Delivery — all exist as management pages; regroup only.

### PARTNERS & OPERATIONS
Agencies, Stations, Delivery Agents, Merchants (vendors/shops), partner payouts (`/admin/management/payouts` filtered view), Support Tickets (`/admin/management/tickets`) — exist; regroup only.

### SECURITY & COMPLIANCE (**mostly NEW**)
| Page | Backend |
|---|---|
| `/admin/security/ip-blocklist` | **NEW** `ip_blocklist` collection + admin CRUD API |
| `/admin/security/rate-limits` | **NEW** `rate_limit_rules` collection + admin CRUD API (enforcement hookup documented as follow-up; no logic changed) |
| `/admin/security/fraud-alerts` | **NEW** `system/fraud_alerts` (engine writes on deviation-guard rejection) + reader |
| `/admin/security/audit-logs` | existing `audit_logs` (already written by user-admin flows) + reader |
| `/admin/security/login-attempts` | `audit_logs` filtered to auth actions + documented writer contract |

### CONTENT & GROWTH
Homepage CMS (**NEW** `/admin/content/homepage` over `system/content/*`), Promotions (`promotions` exists), Notifications & Campaigns (exist), SEO Settings (`/admin/settings/seo` exists), Blog (exists).

### SYSTEM
General Settings, Feature Flags (`/admin/settings/modules` exists; `/admin/modules` legacy → redirect), Integrations & API keys (exists), Languages (**NEW** `/admin/system/languages` — EN/FR coverage from locale files), Maintenance Mode (**NEW** `/admin/system/maintenance` over `system/settings/maintenance`).

## Redirects (301, in `next.config.js`)
- `/admin/modules` → `/admin/settings/modules` (legacy duplicate toggle page; functionality kept, URL merged)
- (No other merges: all regroups keep stable URLs so bookmarks/API consumers never break.)

## Notes / risks
- Agent + Driver keep bespoke shells (documented deviation, Phase 4): RTDB presence
  lifecycle, chrome-less mission pages (`/agent/delivery/*`, `/driver/ride/*`) and the
  central Mission toggle are panel-specific behaviors the generic shell must not absorb
  blindly. Their nav configs exist in `panel-config.ts` for palette/future adoption.
- `ledger-nav` links to a `profile` page with no file (dangling) — removed in the
- PanelShell migration (no replacement page exists).
- `hotel` sidebar links Guest Comms + Audit Log with no page files — mapped to Support Tickets / Audit Logs rather than invented.
- `staff/*` and `store/*` are auth-only stubs — excluded from shell work until panels exist.
- Customer app (`/user`, `/profile`, `BottomNav`) is a consumer surface, not an ops panel — out of scope for PanelShell.
- Screenshots: cannot be produced in this environment (no shell/browser). Each phase ships with a local verification checklist instead (`npm run dev` → :5000, light/dark, 360px/1920px).
