# EataLyft Technologies – Next.js Super App

## Overview
EataLyft Technologies is a multi-service super app built with Next.js 15, Firebase, and Google Genkit AI. It integrates food delivery, ride-hailing, hotel bookings, parcel delivery, and bus travel into a single platform. Key features include a multi-level bus commission system, native mobile hotel booking experiences, unified service history, real-time location tracking, and an advanced messaging system. The project aims to expand service offerings and enhance user and partner experiences across all verticals.

## User Preferences
I want iterative development. Ask before making major changes.

## System Architecture

### UI/UX Decisions
The platform features a responsive design using Tailwind CSS, custom breakpoints, and fluid typography. Branding elements like animated bots and cars enhance user engagement. Mobile headers are "Apple-safe" to accommodate iOS notches, and PWA features include splash screens, install banners, and update notifications. Operator panels across all roles feature a premium red UI with explicit dark/light theme support.

### Technical Implementations
The core application uses Next.js 15 App Router and Firebase for real-time data, authentication, and server-side operations. Google Genkit AI is integrated for AI capabilities, particularly in the chat system. Real-time communication is handled by a standalone Socket.IO server.
- **Transactional Email System**: Event-driven emails via Mailgun with branded templates.
- **Financial & Commission System**: Centralized commission engine with configurable rates.
- **Proximity & Dispatch System**: Real-time location-based job assignment and monitoring.
- **Security Architecture**: Robust middleware for security headers, CORS, API authentication, RBAC, and session management.
- **Messaging System**: Production-grade chat with real-time delivery, Firestore persistence, FCM notifications, and multimedia support (voice notes, location sharing).
- **Secure Communication System**: Full per-booking communication workflow, including secure phone lookups and booking status gates.
- **Mobile Applications**: Four Expo/React Native apps (Customer, Driver, Vendor, Agent) share a common codebase.
- **Bus Commission & Agency Management**: Six-module system for configurable, multi-level pricing and sub-agent management.
- **Native Mobile Hotels**: Full native customer experience for hotel discovery and booking.
- **Unified History**: Single timeline merging all service bookings.
- **Background Location**: Mobile tasks for streaming GPS data.
- **Payout Requests**: System for drivers and agents to request earnings.
- **Ticket Registry & Management**: CRUD operations for bus tickets with seat conflict validation and audit logs.
- **Travel Agency Manager Portal**: Dedicated portals for agency roles with dashboards and analytics.
- **Admin Control Center**: Admin pages for managing environment variables, integrations, and system health.
- **Meta WhatsApp Cloud API**: All outbound WhatsApp messaging via Meta Graph API (`src/lib/meta-whatsapp.ts`). WAHA self-hosted gateway retired. Covers: OTP, orders, rides, bus tickets (with QR code text), food/parcel bookings, wallet credits/debits/top-ups, vendor new-order alerts, driver job alerts, promo campaigns.
- **Intelligent Layout Monitoring System**: Core module for adaptive UI components.
- **Live In-App Tracking**: Shared component for real-time ride and parcel tracking using Google Maps and WebSocket-driven GPS updates.
- **Live Parcel Routing**: Debounced Google Directions API integration for real-time parcel routing, ETA, and fare calculation.
- **Redis Caching Layer**: Production-grade Redis layer covering 10 verticals for caching, session management, rate limiting, geo-indexing, and pub/sub.
- **Profile (mobile-first)**: Comprehensive user profile with identity, stats, EataPay wallet, account settings, and preferences.
- **Centralized Auth + Routing**: Consolidated authentication and routing logic across the application, honoring deep links and preventing open redirects.
- **PWA Auth & Role-Based Routing System**: End-to-end production-grade authentication with `middleware.ts` for session verification, role-specific redirects, and PWA manifest `start_url` handling.
- **Multi-Panel Architecture**: Full multi-tenant setup where each subdomain maps to a Next.js route panel (e.g., `agency.eatalyft.cm` to `/agency`).
- **Creators Hub Dashboard Rebuild**: Redesigned `/creators/dashboard` with a premium red UI, theme toggle, earnings display, promo code sharing, performance stats, and reward milestones.
- **Jarvis AI Bridge**: Integration with an external Python service (Jarvis) for WhatsApp conversations and action triggering, including secure endpoints and rate limiting.
- **WhatsApp CRM Dashboard**: Production-grade two-column CRM inbox at `/admin/whatsapp/crm`. Conversations and messages persisted to Firestore (`wa_conversations/{wa_id}/messages/{id}` subcollection). Real-time updates via Socket.IO `wa:message:new` / `wa:message:status`. Inbound messages auto-saved from the Meta webhook (Jarvis bridge remains optional). Outgoing messages sent via WAHA→Twilio fallback chain and persisted with delivery status. API: `GET /api/whatsapp/conversations`, `GET|POST /api/whatsapp/conversations/:wa_id/messages`, `POST /api/whatsapp/conversations/:wa_id/read`, `PATCH /api/whatsapp/conversations/:wa_id/status`.

## Scalable Auth Architecture (v2) — `src/lib/auth/`

A new authentication system implemented alongside the existing Firebase Auth flow.
All endpoints live at `/api/v2/auth/*`.

### Firestore Collections (strictly separated)
| Collection | Purpose |
|---|---|
| `riders` | End-user / customer profiles |
| `drivers` | Ride-hailing partner profiles |
| `delivery_agents` | Parcel / food delivery agent profiles |
| `handymen` | Home-services partner profiles |
| `admins` | Admin & moderator accounts |
| `wallets` | Central wallet — one doc per uid, linked by uid+role |
| `auth_sessions` | Refresh token storage + session lifecycle |
| `user_index` | Fast email/phone → uid+role lookup for login |

### Auth Endpoints
| Method | Path | Description |
|---|---|---|
| POST | `/api/v2/auth/signup` | Create account in role collection + wallet + index |
| POST | `/api/v2/auth/login` | bcrypt verify → access + refresh tokens |
| POST | `/api/v2/auth/refresh` | Rotate refresh token → new access token |
| POST | `/api/v2/auth/logout` | Revoke session (single or all devices) |
| GET  | `/api/v2/auth/me` | Return safe profile + wallet balance |

### Token System
- **Access Token** — HS256 JWT, role-based TTL (riders/admins: 7d, others: 5d)
- **Refresh Token** — HS256 JWT, 30-day rotation (single-use, stored in `auth_sessions`)
- **Payload**: `{ uid, role, sessionId, issuedAt, type }`
- Signed with `AUTH_TOKEN_SECRET` or falls back to `SESSION_JWT_SECRET`

### Route Guards (`src/lib/auth/guards.ts`)
- `verifyAuth(handler)` — validates Bearer token + session + suspension check
- `verifyRole(['rider', 'admin'])(handler)` — adds role-based access control

### Key Library Files
- `src/lib/auth/types.ts` — TypeScript interfaces for all user models + token payloads
- `src/lib/auth/collections.ts` — Collection name registry + role→collection mapping
- `src/lib/auth/jwt-tokens.ts` — Access + refresh token mint/verify (jose, edge-safe)
- `src/lib/auth/session-store.ts` — Firestore session CRUD + token rotation + revocation
- `src/lib/auth/user-index.ts` — Email/phone lookup helpers for user_index collection
- `src/lib/auth/wallet-service.ts` — Auto-create zero-balance wallet on signup

### Security Rules
- Passwords hashed with bcrypt (cost factor 12) — never stored in plaintext
- `passwordHash` is always stripped before returning profile data
- UID is never exposed in URL params
- Session token rotation: each refresh token is single-use
- Replay detection: stored token mismatch triggers session revocation

### Client-Side v2 Auth Integration (Dashboard Layer)

All role dashboards and login pages now integrate the v2 auth system alongside Firebase Auth.

**Shared Utilities**
- `src/lib/auth-v2-client.ts` — Token storage (localStorage `eal_*` keys), auto-refresh, `loginV2()`, `logoutV2()`, `getValidV2AccessToken()`
- `src/hooks/use-auth-v2.ts` — React hook: reads tokens, fetches `/api/v2/auth/me`, auto-refreshes every 30s, returns `{ v2User, v2Role, isV2Auth, v2Balance, v2Logout, v2Loading }`
- `src/components/auth/v2-auth-badge.tsx` — Green pill badge shown in each dashboard header when a valid v2 session is active; displays role, balance, one-click session logout

**Login Pages — v2 call added (fire-and-forget after Firebase login)**
| Page | Role Hint Sent |
|---|---|
| `/login` | `rider` |
| `/driver/login` | `driver` |
| `/agent/login` | `delivery_agent` |
| `/signup/delivery/login` | `delivery_agent` |
| `/admin/login` | `admin` |
| `/vendor/login` | (no hint — vendor not yet a v2 role) |
| `/signup/handyman` (post-signup auto-login) | `handyman` |

**Dashboards — v2 auth integrated**
| Dashboard | Hook | Badge Location |
|---|---|---|
| `/dashboard` (rider) | `useAuthV2` | Below OffersBanner, centered |
| `/driver/dashboard` | `useAuthV2` | Header right-rail (md+) |
| `/agent/dashboard` | `useAuthV2` | Header right-rail (md+) |
| `/handyman/dashboard` | `useAuthV2` | Header right-rail (md+) |
| `/admin/dashboard` | `useAuthV2` | Absolute top-right (md+) |
| `/vendor/dashboard` | `useAuthV2` | Header right-rail (md+) |

The integration is fully backward-compatible: if no v2 session exists, `isV2Auth` is false and the badge is hidden. Firebase Auth continues to function as the primary auth guard for all dashboards.

## External Dependencies
- **Firebase**: Firestore, Firebase Auth, Firebase Admin SDK
- **Google Genkit AI**: Gemini
- **AWS S3**: File storage
- **Mailgun**: Transactional email services
- **MeSomb**: Payment gateway
- **Meta WhatsApp Cloud API**: Primary and sole WhatsApp notification channel
- **Twilio**: Retired from WhatsApp; available for SMS if needed
- **Google Maps API**: Mapping and location services
- **Socket.IO**: Real-time communication
- **Zustand**: State management
- **React Native / Expo SDK**: Mobile application development
- **shadcn/ui (Radix UI)**: UI component library
- **qrcode / react-native-qrcode-svg**: QR code generation
- **html2canvas**: Capturing HTML elements as images