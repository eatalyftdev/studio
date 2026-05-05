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
- **WAHA WhatsApp Gateway**: Self-hosted WhatsApp notification microservice integration.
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

## External Dependencies
- **Firebase**: Firestore, Firebase Auth, Firebase Admin SDK
- **Google Genkit AI**: Gemini
- **AWS S3**: File storage
- **Mailgun**: Transactional email services
- **MeSomb**: Payment gateway
- **WAHA (WhatsApp HTTP API)**: Self-hosted WhatsApp gateway (primary)
- **Twilio**: SMS and WhatsApp notifications (fallback)
- **Google Maps API**: Mapping and location services
- **Socket.IO**: Real-time communication
- **Zustand**: State management
- **React Native / Expo SDK**: Mobile application development
- **shadcn/ui (Radix UI)**: UI component library
- **qrcode / react-native-qrcode-svg**: QR code generation
- **html2canvas**: Capturing HTML elements as images