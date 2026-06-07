---
name: Background location architecture
description: Three-layer GPS update strategy for driver/agent dashboards on web PWA.
---

## Rule
GPS location updates use three layers in priority order:
1. **Socket.IO** `location:update` — lowest latency, connected only
2. **HTTP POST** `/api/location/update` — durable; upserts to Supabase `live_locations` for Realtime
3. **IndexedDB queue** — offline buffer; flushed by Service Worker via Background Sync / PeriodicSync

## Auth token flow
The v2 access token is read from `localStorage` key `eal_access_token` in the hook, then persisted to IndexedDB `eatalyft-auth` / store `tokens` / key `current`. The SW reads it from there when flushing the queue while the tab is in background.

**Why:** The SW has no access to localStorage or React state. IndexedDB is the only shared, persistent store accessible from both page and SW context.

## How to apply
- `useBackgroundLocation` accepts `accessToken?: string`; driver/agent dashboards pass `localStorage.getItem('eal_access_token')` (guarded by `authV2.v2User`).
- `flushPendingLocations()` in `public/sw.js` reads from `eatalyft-location-queue` IDB, authenticates with the stored token, and POSTs to `/api/location/update`.
- PeriodicSync tag: `location-sync` (Chrome Android installed PWA, ~15 s interval).
- GPS notification tag: `gps-active` (persistent, silent — keeps Chrome Android SW alive).
