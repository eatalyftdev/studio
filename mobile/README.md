# EataLyft Mobile Apps

Three Expo/React Native apps sharing a common backend and shared utilities.

## Apps

### 1. Customer App (`mobile/customer/`)
Full-featured super app for end users.

**Screens:**
- Welcome / Sign In / Sign Up
- Home Dashboard (all services)
- Ride Booking (LyftGo) with live tracking
- Food Ordering (Eatz) with restaurant listings
- Parcel Delivery booking
- EataPay Wallet with MoMo top-up
- Notifications center
- Profile & settings

### 2. Driver App (`mobile/driver/`)
Partner app for ride drivers.

**Screens:**
- Welcome / Sign In / Driver Registration (with KYC)
- Live Map Dashboard with Online/Offline toggle
- Ride Request pop-up (accept/reject with countdown)
- Active Ride screen with step-by-step actions
- Trip History with earnings breakdown
- Earnings Dashboard (Today/Week/Month/All Time)
- Driver Profile

### 3. Vendor App (`mobile/vendor/`)
Restaurant/store management app.

**Screens:**
- Welcome / Vendor Sign In
- Dashboard with store open/close toggle
- Orders list with filtering (Pending/Preparing/Ready/etc.)
- Order Detail with item breakdown and payout info
- Menu Management (add/toggle availability/delete items)
- Add Menu Item
- Analytics Dashboard (revenue, top items, completion rate)
- Store Profile

---

## Shared Layer (`mobile/shared/`)

| File | Purpose |
|------|---------|
| `firebase.ts` | Firebase Auth, Firestore, RTDB init |
| `api.ts` | API wrapper + all endpoint functions |
| `socket.ts` | Socket.IO client with reconnection |
| `store.ts` | Zustand stores (Auth, Ride, Cart, Order, Wallet, Notifications, Driver) |
| `hooks.ts` | React hooks for auth, realtime data, location, socket, FCM |
| `theme.ts` | Colors, Fonts, Spacing, BorderRadius, Shadow tokens |
| `types.ts` | Full TypeScript type definitions |
| `utils.ts` | formatCurrency, formatDate, getStatusColor, estimateFare, etc. |

---

## Backend API Reference

All APIs are on the main Next.js backend. Authentication via Firebase ID Token (`Authorization: Bearer <token>`).

### Auth
```
POST /api/auth/fcm-token      Register FCM push token
```

### Rides
```
POST /api/rides/request       Request a new ride
POST /api/rides/accept        Driver accepts ride
POST /api/rides/arrived       Driver marks arrival
POST /api/rides/start         Driver starts ride
POST /api/rides/complete      Complete ride + settle payment
POST /api/rides/cancel        Cancel ride
POST /api/rides/fetch         Get ride details
```

### Food / Orders
```
POST /api/services/food/create         Create food order
POST /api/services/food/fetch          Get order details
POST /api/services/food/vendor-ready   Vendor marks order ready
POST /api/services/food/complete       Agent completes delivery
POST /api/services/food/admin-assign   Admin assigns delivery agent
```

### Parcels
```
POST /api/services/parcel/create       Book parcel delivery
POST /api/services/parcel/complete     Complete parcel delivery
POST /api/services/parcel/admin-assign Assign agent to parcel
```

### Payments (MeSomb - MTN/Orange Money)
```
POST /api/payments/initiate    Initiate mobile money payment
POST /api/payments/status      Check payment status
```

### Services (Handyman / Nanny / etc.)
```
POST /api/services/create      Book a home service
POST /api/services/complete    Mark service complete
POST /api/services/assign      Assign provider to service
```

---

## Real-time Events (Socket.IO)

### Customer receives:
- `ride_request_update` — Ride status changes
- `driver_location` — Driver GPS coordinates
- `order_status_update` — Food order status

### Driver receives:
- `ride_request` — New ride request to accept/reject

### Vendor receives:
- `order_created` — New food order notification

### All roles:
- `sendNotification` — General platform notifications

---

## Environment Variables

Copy `.env.example` to `.env` in each app directory:

```env
EXPO_PUBLIC_API_URL=https://eatalyft.cm
EXPO_PUBLIC_WS_URL=https://eatalyft.cm
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_DATABASE_URL=
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=   # Customer + Driver only
```

---

## Setup & Development

```bash
# Install dependencies (in each app directory)
cd mobile/customer && npm install
cd mobile/driver && npm install
cd mobile/vendor && npm install

# Start development server
npx expo start

# Build for Android
eas build --platform android

# Build for iOS
eas build --platform ios
```

---

## Architecture Notes

- **Auth Guard**: Each app checks user role on login — customer app requires `role: 'user'`, driver requires `role: 'driver'`, vendor requires `role: 'vendor'`
- **Firestore Real-time**: All live data (rides, orders, wallet) uses `onSnapshot` listeners via `useRealtimeDoc` / `useRealtimeCollection` hooks
- **Location Tracking**: Drivers' GPS is streamed via Socket.IO every 3 seconds when online
- **FCM Push Notifications**: Registered on app start for all roles via `registerFcmToken`
- **Earnings Split**: Platform takes 25%, service providers receive 75% (enforced server-side)
- **Payment**: MTN MoMo & Orange Money via MeSomb; wallet top-ups trigger server-side balance updates via webhook

---

## Folder Structure

```
mobile/
├── shared/
│   ├── api.ts          API layer
│   ├── firebase.ts     Firebase init
│   ├── hooks.ts        React hooks
│   ├── socket.ts       WebSocket client
│   ├── store.ts        Zustand state
│   ├── theme.ts        Design tokens
│   ├── types.ts        TypeScript types
│   └── utils.ts        Utility functions
├── customer/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── (auth)/
│   │   │   ├── index.tsx    Welcome
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   ├── (tabs)/
│   │   │   ├── index.tsx    Home
│   │   │   ├── rides.tsx    Book ride
│   │   │   ├── food.tsx     Order food
│   │   │   ├── wallet.tsx   EataPay
│   │   │   └── profile.tsx
│   │   ├── ride/[id].tsx    Live tracking
│   │   ├── food/[id].tsx    Restaurant menu
│   │   ├── parcel/index.tsx
│   │   └── notifications.tsx
│   ├── app.json
│   ├── package.json
│   └── babel.config.js
├── driver/
│   ├── app/
│   │   ├── (auth)/  welcome, login, register+KYC
│   │   ├── (tabs)/  dashboard, trips, earnings, profile
│   │   └── ride/[id].tsx  Active ride management
│   ├── app.json
│   └── package.json
└── vendor/
    ├── app/
    │   ├── (auth)/  welcome, login
    │   ├── (tabs)/  dashboard, orders, menu, analytics, profile
    │   ├── order/[id].tsx
    │   └── menu/add.tsx
    ├── app.json
    └── package.json
```
