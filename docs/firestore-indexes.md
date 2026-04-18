# EataLyft Horizon — Firestore Composite Indexes

All indexes are declared in `firestore.indexes.json` at the project root.
Deploy them all at once with:
```
firebase deploy --only firestore:indexes
```

---

## How to Read This Document

Each entry lists:
- **Collection** — the Firestore collection the index is on
- **Fields** — the ordered field paths and sort directions
- **Scope** — `COLLECTION` (single collection) or `COLLECTION_GROUP` (across all subcollections with that name)
- **Used By** — the page(s) or file(s) that issue the query requiring this index
- **Query** — the Firestore query pattern

---

## ⚠ Known Runtime Error (Reported via Firebase Console)

**Collection:** `bus`
**Fields:** `tripId ASC → status ASC → __name__ ASC`
**Firebase Console Link:** https://console.firebase.google.com/v1/r/project/studio-5970129460-290fb/firestore/indexes?create_composite=ClNwcm9qZWN0cy9zdHVkaW8tNTk3MDEyOTQ2MC0yOTBmYi9kYXRhYmFzZXMvKGRlZmF1bHQpL2NvbGxlY3Rpb25Hcm91cHMvYnVzL2luZGV4ZXMvXxABGgoKBnRyaXBJZBABGgoKBnN0YXR1cxABGgwKCF9fbmFtZV9fEAE

This is already included in `firestore.indexes.json`. Use the link above (or `firebase deploy`) to create it.

---

## Index Catalog

### Collection: `bus`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `tripId ASC, status ASC, __name__ ASC` | COLLECTION | `src/app/agency/trips/[tripId]/seats/page.tsx` — agency seat map showing booked vs available seats per trip |
| 2 | `userId ASC, createdAt DESC` | COLLECTION | `src/app/profile/history/page.tsx`, `src/hooks/use-user-notifications.ts` — user bus ticket history feed |
| 3 | `agencyId ASC, createdAt DESC` | COLLECTION | `src/app/station/bookings/page.tsx` — station manager bookings list for their agency |
| 4 | `userId ASC, status ASC` | COLLECTION | `src/app/profile/page.tsx` — profile page stat: count of used tickets (`where status == 'used'`) |

---

### Collection: `rides`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, createdAt DESC` | COLLECTION_GROUP | `src/app/profile/history/page.tsx`, `src/hooks/use-user-notifications.ts` — user ride history feed |
| 2 | `driverId ASC, createdAt DESC` | COLLECTION | `src/app/driver/history/page.tsx`, `src/app/driver/wallet/page.tsx` — driver ride history |
| 3 | `status ASC, createdAt DESC` | COLLECTION | `src/app/admin/management/rides/page.tsx` — admin rides table (filter by status) |
| 4 | `driverId ASC, status ASC` | COLLECTION | `src/app/driver/profile/page.tsx` — driver profile completed ride count (`where status == 'completed'`) |

---

### Collection: `food_orders`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, orderDate DESC` | COLLECTION_GROUP | `src/app/profile/history/page.tsx`, `src/hooks/use-user-notifications.ts` — user food order history |
| 2 | `vendorId ASC, orderDate DESC` | COLLECTION | `src/app/vendor/dashboard/page.tsx` — vendor order feed |
| 3 | `agentId ASC, orderDate DESC` | COLLECTION | `src/app/agent/dashboard/page.tsx` — agent recent deliveries |
| 4 | `agentId ASC, status ASC, orderDate DESC` | COLLECTION | `src/app/agent/profile/page.tsx` — agent profile: delivered food orders sorted by date |
| 5 | `agentId ASC, status ASC` | COLLECTION | `src/app/agent/dashboard/page.tsx`, `src/app/agent/payouts/page.tsx` — agent delivered order count (no sort needed) |
| 6 | `userId ASC, status ASC` | COLLECTION | `src/app/profile/page.tsx` — profile page delivered food count stat |

---

### Collection: `parcels`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, createdAt DESC` | COLLECTION_GROUP | `src/app/profile/history/page.tsx`, `src/hooks/use-user-notifications.ts` — user parcel history |
| 2 | `agentId ASC, createdAt DESC` | COLLECTION | `src/app/agent/dashboard/page.tsx` — agent recent parcel activity |
| 3 | `agentId ASC, status ASC, createdAt DESC` | COLLECTION | `src/app/agent/profile/page.tsx` — agent profile: delivered parcels sorted by date |
| 4 | `agentId ASC, status ASC` | COLLECTION | `src/app/agent/dashboard/page.tsx`, `src/app/agent/payouts/page.tsx` — agent delivered parcel count |
| 5 | `userId ASC, status ASC` | COLLECTION | `src/app/profile/page.tsx` — profile page delivered parcel count stat |

---

### Collection: `hotel_bookings`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, createdAt DESC` | COLLECTION | `src/app/profile/history/page.tsx`, `src/hooks/use-user-notifications.ts` — user hotel booking history |

---

### Collection: `support_tickets`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, createdAt DESC` | COLLECTION | `src/app/profile/support/page.tsx`, `src/app/profile/history/page.tsx` — user support ticket list |

---

### Collection: `payout_requests`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, requestedAt DESC` | COLLECTION | `src/app/agent/payouts/page.tsx`, `src/app/vendor/payouts/page.tsx` — agent and vendor payout request history |

---

### Collection: `promo_codes`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `creatorId ASC, createdAt DESC` | COLLECTION | `src/app/influencer/dashboard/page.tsx` — influencer's own promo codes list |
| 2 | `code ASC, isActive ASC` | COLLECTION | `src/lib/promo-engine.ts` — promo code validation at checkout |
| 3 | `isActive ASC, createdAt DESC` | COLLECTION | `src/app/admin/management/promotions/page.tsx` — admin active promos filter |

---

### Collection: `reviews`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `targetId ASC, createdAt DESC` | COLLECTION | `src/app/handyman/history/page.tsx`, `src/app/nanny/history/page.tsx`, `src/app/driver/profile/page.tsx` — reviews for a specific driver/handyman/nanny |
| 2 | `userId ASC, createdAt DESC` | COLLECTION | General user-authored review history |

---

### Collection: `handyman_jobs`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `handymanId ASC, scheduledAt DESC` | COLLECTION | `src/app/handyman/history/page.tsx` — handyman job history sorted by schedule date |
| 2 | `handymanId ASC, status ASC, scheduledAt ASC` | COLLECTION | Handyman active/pending jobs filter |
| 3 | `handymanId ASC, createdAt DESC` | COLLECTION | Handyman dashboard recent jobs |
| 4 | `userId ASC, createdAt DESC` | COLLECTION | User's handyman booking history |

---

### Collection: `nanny_jobs`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `nannyId ASC, scheduledAt DESC` | COLLECTION | `src/app/nanny/history/page.tsx` — nanny job history sorted by schedule date |
| 2 | `nannyId ASC, status ASC, scheduledAt ASC` | COLLECTION | Nanny active/pending jobs filter |
| 3 | `nannyId ASC, createdAt DESC` | COLLECTION | Nanny dashboard recent jobs |
| 4 | `userId ASC, createdAt DESC` | COLLECTION | User's nanny booking history |

---

### Collection: `rooms`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `hotelId ASC, updatedAt DESC` | COLLECTION | `src/app/hotel/rooms/page.tsx`, `src/app/hotel/bookings/page.tsx` — hotel manager's room list |

---

### Collection: `trips`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `agencyId ASC, departureAt DESC` | COLLECTION | `src/app/station/trips/page.tsx`, `src/app/station/dashboard/page.tsx` — station manager trip list for their agency |
| 2 | `agencyId ASC, status ASC, departureAt ASC` | COLLECTION | Agency trip filter by status + date |
| 3 | `status ASC, departureAt ASC` | COLLECTION | Admin travel/trips page: upcoming active trips |

---

### Collection: `transactions`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, transactionDate DESC` | COLLECTION | `src/app/driver/wallet/page.tsx`, `src/app/agency/wallet/page.tsx` — per-user transaction ledger (subcollection `users/{uid}/transactions`) |
| 2 | `influencerId ASC, transactionDate DESC` | COLLECTION | Influencer earnings ledger |

---

### Collection: `driver_requests`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `driverId ASC, status ASC, createdAt DESC` | COLLECTION | Driver request history filtered by status |
| 2 | `rideId ASC, status ASC` | COLLECTION | Lookup driver requests for a specific ride |

---

### Collection: `notifications`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `userId ASC, createdAt DESC` | COLLECTION | In-app notification feed per user |

---

### Collection: `server_logs`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `status ASC, timestamp DESC` | COLLECTION | `src/app/admin/management/server-logs/page.tsx` — admin log viewer filtered by status (error/warn/info) |

---

### Collection: `partners`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `isActive ASC, order ASC` | COLLECTION | `src/components/sections/partners.tsx` — homepage partners carousel (only active, ordered) |

---

### Collection: `testimonials`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `isActive ASC, createdAt DESC` | COLLECTION | Homepage testimonials section (only active, newest first) |

---

### Collection: `travel_deals`

| # | Fields | Scope | Used By |
|---|--------|-------|---------|
| 1 | `isActive ASC, order ASC` | COLLECTION | Travel deals listing (only active, ordered) |

---

## Deployment Steps

1. Install Firebase CLI if not already installed:
   ```bash
   npm install -g firebase-tools
   ```
2. Login and select the correct project:
   ```bash
   firebase login
   firebase use studio-5970129460-290fb
   ```
3. Deploy only the indexes:
   ```bash
   firebase deploy --only firestore:indexes
   ```
4. Index building takes 1–5 minutes in Firebase Console. Queries will fail with `FAILED_PRECONDITION` until building is complete.

---

## Adding New Indexes

When you encounter a `FAILED_PRECONDITION: The query requires an index` error at runtime:
1. Copy the URL from the error message or Firebase Console
2. Add the corresponding entry to `firestore.indexes.json`
3. Document it in this file under the correct collection section
4. Run `firebase deploy --only firestore:indexes`
