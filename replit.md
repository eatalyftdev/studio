# EataLyft Technologies – Next.js Super App

## Overview
EataLyft Technologies is a multi-service platform, encompassing food delivery, ride-hailing, hotel bookings, parcel delivery, and bus travel. Built with Next.js 15, Firebase, and Google Genkit AI, the project aims to provide a comprehensive super app experience. The platform includes sophisticated features like a multi-level bus commission and agency management system, native mobile hotel booking experiences, unified service history, real-time location tracking, and an advanced messaging system. Business vision includes expanding service offerings and refining user and partner experiences across all verticals.

## User Preferences
I want iterative development. Ask before making major changes.

## System Architecture

### UI/UX Decisions
- **Responsive Design**: A system-wide responsive framework is implemented using Tailwind CSS, custom breakpoints, and a `useResponsive` hook. Fluid typography, adaptive layouts, safe area utilities for mobile, and touch target minimums ensure a consistent experience across devices.
- **Branding**: Utilizes brand assets like `eatalyft-car.png` and `eatalyft-bot.png` in animated components (`<EatalyftBot>`, `<EatalyftCarLoader>`) to enhance user engagement and brand recognition.
- **Apple-Safe Headers**: Mobile app headers (e.g., in Ride onboarding, Food, Parcel) are designed to be "Apple-safe" using `pt-safe` to accommodate iOS notches and dynamic islands.
- **PWA Features**: Includes splash screens, an install banner for seamless PWA adoption (with iOS-specific guides), and app update notifications.

### Critical Environment Notes
- **SWC Binary Fix (Apr 2026)**: The `@next/swc-linux-x64-gnu` and `swc-linux-x64-musl` native binaries were corrupted during a failed `npm install` (ENOTEMPTY error). This caused Next.js to crash with a Bus error (SIGBUS) immediately after printing "✓ Starting...". Fix: downloaded fresh binaries from the Next.js CDN via `.cache/next-swc/` and replaced them in `node_modules/@next/swc-linux-x64-*/`. If this happens again, delete the `.node` files and restart — Next.js will auto-download fresh ones.
- **Custom Dev Server**: `server/dev-server.js` — uses the Next.js programmatic API (`next({ dev: true })`) instead of the CLI's IPC parent-child architecture. More stable in the Replit environment. `npm run dev` points to this script.

### Technical Implementations
- **Next.js 15 App Router**: The core framework for the web application, leveraging server components and modern Next.js features.
- **Firebase**: Used for real-time database (Firestore), authentication (Firebase Auth), and server-side operations (Firebase Admin SDK).
- **Google Genkit AI**: Integrated for AI capabilities, particularly in the chat system for FCM push notifications.
- **WebSocket Engine (Socket.IO)**: A standalone Socket.IO server running on port 3001 provides real-time communication for chat, location updates, and mission lifecycle events across all roles.
- **Transactional Email System**: Event-driven email triggers for various platform actions (e.g., ride booked, ticket booked) using Mailgun and branded, mobile-responsive templates with embedded QR codes.
- **Financial & Commission System**: A centralized commission engine with admin-configurable rates stored in Firestore, supporting multi-level pricing and partner yield calculations.
- **Proximity & Dispatch System**: Real-time location-based filtering for job assignments (drivers/agents) and monitoring (dispatch), with configurable radii.
- **Security Architecture**: Robust middleware for security headers, strict CORS, API authentication (`verifyToken`, `requireAdmin`), RBAC (Role-Based Access Control) with granular permissions, centralized logout, and multi-tab session synchronization.
- **Messaging System**: A production-grade WhatsApp-like messaging system with real-time delivery via WebSockets, Firestore persistence, FCM push notifications, and online presence tracking.
- **Mobile Applications**: Four production-ready Expo/React Native apps (Customer, Driver, Vendor, Agent) sharing a common codebase for APIs, Firebase, Socket.IO, Zustand stores, hooks, and theming.

### Feature Specifications
- **Bus Commission & Agency Management**: A six-module system replacing legacy hardcoded fees with a fully configurable, multi-level pricing engine. Includes admin consoles for pricing, revenue analytics, and sub-agent management. Supports per-seat and per-booking breakdowns, route overrides, and peak multipliers.
- **Native Mobile Hotels**: Full native customer hotel discovery, detail, and booking screens. Includes category filtering, top towns carousel, nearby listings, real-time room selection, and integration with unified history. Hotel owner profiles gained operational settings.
- **Unified History**: A single timeline merging all service bookings (rides, food, parcels, bus, hotels) with filtering, sorting, and deep-linking capabilities.
- **Background Location**: Mobile tasks for streaming driver/agent GPS to Socket.IO and RTDB, even when the app is backgrounded.
- **Payout Requests**: A system for drivers and agents to request payouts from their earnings, managed by the web admin.
- **Ticket Registry & Management**: Comprehensive CRUD operations for bus tickets, including seat conflict validation, atomic updates, and an immutable audit log for every change. Global manager views and station-level booking management are provided.
- **Travel Agency Manager Portal**: Dedicated portals for `agency_manager` and `sub_agent` roles with specific dashboards, trip management, sub-account management, fleet registry, wallet, and analytics.
- **Admin Control Center**: New admin pages for managing environment variables, integrations, system jobs, and health checks.
- **WAHA WhatsApp Gateway**: Self-hosted WhatsApp notification microservice integration. Includes `src/lib/waha.ts` (gateway client), `src/lib/notifications.ts` (unified dispatcher with NotificationEvent enum wired into all service flows), 6 admin API routes under `/api/admin/waha/*` (status, restart, qr, check, logs, resend), and `/admin/whatsapp` admin management page with real-time Socket.IO `waha:status` events. New routes: `/api/wallet/credit`, `/api/wallet/debit`, `/api/auth/otp`. Wallet and OTP operations fire WhatsApp + FCM notifications.
- **Intelligent Layout Monitoring System**: A core module and set of React hooks for monitoring and reacting to layout changes, enabling adaptive UI components.
- **Live In-App Tracking (Apr 2026)**: Both ride (`/ride/[rideId]`) and parcel (`/parcel/[parcelId]`, `/track/[parcelId]`) tracking screens render through a single shared `<LiveRouteMap />` component. The map decodes the stored `routePolyline` instantly via `google.maps.geometry.encoding.decodePath` (no Directions round-trip), then falls back to the Directions service if absent. A new `useLivePartnerLocation(partnerId)` hook subscribes to the WebSocket Engine `tracking:{partnerId}` room (via `trackUser`/`untrackUser`) and listens for `location:broadcast` events; it returns `{position, trail, isLive, ageMs}` and degrades gracefully to the Firestore `drivers/{id}.location` or `agents/{id}.currentLocation` snapshot when the socket is unavailable. The booking pages capture route metadata (`routeDistanceMeters`, `routeDurationSeconds`, `routePolyline`) at submit time — parcels through `/api/services/parcel/create`, rides through `/api/rides/request` (also persisting `distanceKm`, `etaMinutes`, `promoId/Code/discount`). Firestore rules type-check these new fields on create for both `parcels` and `rides`; new composite index `rides(userId, status, createdAt desc)` powers the live active-ride card. A green animated "Live" pill appears on the map whenever socket-driven GPS is fresh.
- **Live Parcel Routing (Apr 2026)**: The parcel page (`/parcel`) now calls the Google Directions API (debounced, cancellable) whenever both Collection Node and Delivery Terminal are set. Real driving distance + duration drive a live `Estimated Total` breakdown (tier baseFare + per-km × distance × speed multiplier − promo) and the on-screen ETA. Route metadata (`routeDistanceMeters`, `routeDurationSeconds`, `routePolyline`, `distanceFareXAF`, `baseFareXAF`) is persisted on parcel creation through `useBooking` → `/api/services/parcel/create`. Firestore rules type-check these new fields on create; new composite indexes on `parcels(userId, status, createdAt desc)` and `parcels(userId, status, updatedAt desc)` power the live active-parcel card. The Apple-safe header was added to `/parcel`, the typing bug in `PlaceAutocompleteInput` was fixed (focus-aware sync), `/profile/addresses` gained tap-to-edit (re-search or drag-pin) on each saved address, and `ProfileSubHeader` now uses `max(env(safe-area-inset-top), 0.5rem)` for guaranteed iOS notch clearance.
- **Profile (mobile-first)**: `/profile` shows a dark identity card, 4-stat row (rides/orders/parcels/rating), EataPay wallet (with hide/show + Add Money/Send/Transactions actions), Account list (Personal Info, Security, Payment Methods, Saved Addresses, Notifications, Privacy), Preferences list (Default Ride Type, Food Preferences, Language, Theme, Accessibility), EataLyft Premium card, Activity Summary with month-over-month % delta, and Logout. Sub-routes: `/profile/addresses` (CRUD via `users/{uid}/addresses` subcollection), `/profile/payment-methods` (CRUD via `users/{uid}/payment_methods` subcollection — only `last4`+`brand` for cards), `/profile/notifications`, `/profile/privacy`, `/profile/security` (password reset, 2FA toggle, biometric toggle, sign-out everywhere), `/profile/preferences` (default ride type, food tags, accessibility). All preferences persist to `users/{uid}.preferences.{notifications,privacy,security,defaultRideType,foodPreferences,accessibility,theme}` and are visible/editable from the admin user editor. Firestore rules grant the owner read+write on `addresses` and `payment_methods` subcollections; admin retains full access.

## External Dependencies
- **Firebase**: Firestore, Firebase Auth, Firebase Admin SDK
- **Google Genkit AI**: Gemini
- **AWS S3**: For file storage (region `af-south-1`)
- **Mailgun**: For transactional email services
- **MeSomb**: Payment gateway
- **WAHA (WhatsApp HTTP API)**: Self-hosted WhatsApp gateway (primary), with Twilio as fallback
- **Twilio**: For SMS and WhatsApp notifications (fallback)
- **Google Maps API**: For mapping and location services
- **Socket.IO**: For real-time communication
- **Zustand**: State management for web and mobile
- **React Native**: Mobile application framework
- **Expo SDK**: Mobile application development tools
- **shadcn/ui (Radix UI)**: UI component library
- **qrcode / react-native-qrcode-svg**: QR code generation
- **html2canvas**: For capturing HTML elements as images