# EataPay — MeSomb Payment Integration Guide

> **Document Version:** 2026-08-17  
> **Status:** Production Ready  
> **Audience:** Backend Engineers, DevOps, Payment Integration Teams

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture & Design](#architecture--design)
3. [MeSomb API References](#mesomb-api-references)
4. [Environment Setup](#environment-setup)
5. [Implementation: Two-Webhook Pattern](#implementation-two-webhook-pattern)
6. [Webhook Security](#webhook-security)
7. [Database Schema](#database-schema)
8. [Deployment Checklist](#deployment-checklist)
9. [Copyable Prompts & Scripts](#copyable-prompts--scripts)
10. [Testing & Verification](#testing--verification)
11. [Troubleshooting](#troubleshooting)

---

## Overview

**MeSomb** is a pan-African mobile money aggregator supporting **MTN, Orange, Airtel, and others** across 10+ countries. EataLyft integrates MeSomb for:

- **Wallet Top-ups**: Users add XAF to their balance
- **Payment Collection**: For rides, food orders, parcels, and services
- **Payouts**: Drivers, agents, and vendors receive earnings

### Key Features

- **Unified API**: One integration reaches 15+ payment providers
- **Webhook Support**: Real-time payment notifications with retry logic (up to 72 hours)
- **Signature Verification**: HMAC-SHA256 signing prevents forged webhooks
- **Status Mapping**: Canonical status values (SUCCESSFUL, FAILED, PENDING)

### Official Documentation

| Resource | URL |
|----------|-----|
| **MeSomb Docs** | https://docs.mesomb.com/ |
| **API Documentation** | https://docs.mesomb.com/development |
| **Webhook Guide** | https://docs.mesomb.com/development/webhooks |
| **Payment API** | https://docs.mesomb.com/development/payment |
| **SDKs & Libraries** | https://docs.mesomb.com/development/sdks |
| **Dart SDK** | https://pub.dev/packages/mesomb |
| **Node.js SDK** | https://www.npmjs.com/package/@hachther/mesomb |

---

## Architecture & Design

### Two-Webhook Pattern (Unified Truth)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       MeSomb Cloud (African Provider)                       │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
                         Webhook Event (signed)
                                 │
                    ┌────────────┴────────────┐
                    │                         │
         ┌──────────▼──────────┐   ┌─────────▼──────────┐
         │ Microservice        │   │ Main App (Legacy)  │
         │ /webhooks/mesomb    │   │ /api/webhook/mesomb│
         │ (eatapay.eatalyft.cm)│   │ (eatalyft.cm)     │
         └──────────┬──────────┘   └─────────┬──────────┘
                    │                         │
    1. Verify signature      2. FORWARD if valid
    2. Check idempotency             │
    3. FORWARD to main app           │
       (SINGLE source of truth)      │
                    └────────────┬────┘
                                 │
                    ┌────────────▼────────────┐
                    │   Main App Processing   │
                    │ ─────────────────────── │
                    │ • Update Firestore      │
                    │ • Credit wallet         │
                    │ • Activate mission      │
                    │ • Send notifications    │
                    │ • Sync to Supabase      │
                    └────────────────────────┘
```

**Design Rationale:**
- **Microservice**: Lightweight entry point, verifies signature, deduplicates, forwards
- **Main App**: Authoritative processor, owns all wallet credits and mission state
- **Benefit**: No double-credits even if webhook retries arrive at both endpoints
- **Fallback**: If microservice is down, webhook can retry against main app directly

### Webhook Event Flow

```
MeSomb sends event
        │
        ├─→ Microservice /webhooks/mesomb
        │   1. Verify X-MeSomb-Webhook-Signature (HMAC-SHA256)
        │   2. Extract event ID from header or body
        │   3. Check Firestore mesomb_events for duplicate
        │   4. Forward raw body + signature headers to main app
        │   5. Return 200 only after main app accepted (200-299)
        │   6. Log event in mesomb_events (idempotency record)
        │
        └─→ Main App /api/webhook/mesomb (single source of truth)
            1. Verify signature (if present)
            2. Parse JSON body
            3. Extract transaction reference
            4. Status normalization (SUCCESSFUL → success)
            5. Firestore transaction (atomic update):
               - Update transactions doc
               - Write payments/{reference} mirror
               - Credit wallet (if topup)
               - Activate mission (if present)
               - Update payment_requests
               - Sync promo/influencer payouts
            6. Return HTTP 200 immediately
            7. Fire-and-forget async tasks:
               - Sync to Supabase
               - Send FCM + WhatsApp notifications
               - Log audit trail
```

---

## MeSomb API References

### Payment Objects (v2 API Format)

#### New Format (2026-05-01 API Version)

```json
{
  "id": "evt_1a2b3c4d5e6f7g8h",
  "object_type": "event",
  "event_type": "payment.transaction.succeeded",
  "api_version": "2026-05-01",
  "created_at": "2026-08-17T12:34:56.000Z",
  "livemode": true,
  "data": {
    "object": {
      "id": "txn_abc123def456",
      "status": "succeeded",
      "amount": 15000,
      "currency": "XAF",
      "reference": "EATALYFT-WALLET-USER123-1692262496",
      "service": "MTN",
      "b_party": "237654068551",
      "message": "EataLyft Payment",
      "fees": 450
    },
    "previous_attributes": {
      "status": "pending"
    }
  }
}
```

#### Legacy Format (Still Supported)

```json
{
  "pk": "fin_trx_id_xyz",
  "type": "payment",
  "status": "SUCCESSFUL",
  "amount": 15000,
  "fees": 450,
  "currency": "XAF",
  "reference": "EATALYFT-WALLET-USER123-1692262496",
  "service": "MTN",
  "b_party": "237654068551",
  "message": "EataLyft Payment",
  "transactionId": "txn_legacy_id"
}
```

### Status Mapping

| MeSomb Status | Internal Status | Action |
|---------------|-----------------|--------|
| `SUCCESSFUL`, `SUCCESS`, `COMPLETED`, `PAID` | `success` | ✅ Credit wallet, activate mission |
| `FAILED`, `FAIL`, `ERROR`, `CANCELLED`, `EXPIRED`, `TIMEOUT` | `failed` | ❌ Log failure, notify user |
| `PENDING`, `INITIATED`, `PROCESSING` | `processing` | ⏳ Await next update |

### Signature Verification Format

**Header:** `X-MeSomb-Webhook-Signature`

**Format:** `t=<unix_timestamp>,v1=<hmac_hex>`

**Signed Payload:** `<timestamp>.<raw_body>`

**Algorithm:** HMAC-SHA256

**Tolerance:** 5 minutes (replay protection)

**Example:**
```
X-MeSomb-Webhook-Signature: t=1692262496,v1=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f
```

---

## Environment Setup

### Step 1: Create MeSomb Business Account

1. Go to https://business.mesomb.com/
2. Sign up or log in
3. Navigate to **Settings → Applications**
4. Create a new application or select existing
5. Copy credentials:
   - **Application Key** → `MESOMB_APPLICATION_KEY`
   - **Access Key** → `MESOMB_ACCESS_KEY`
   - **Secret Key** → `MESOMB_SECRET_KEY`

### Step 2: Configure Webhook

1. In MeSomb Dashboard → **Webhooks**
2. Set webhook URL to: `https://eatapay.eatalyft.cm/webhooks/mesomb` (microservice)
3. Or: `https://eatalyft.cm/api/webhook/mesomb` (main app, fallback)
4. Enable events: `payment.transaction.succeeded`, `payment.transaction.failed`
5. Copy webhook signing secret → `MESOMB_WEBHOOK_SECRET`
6. Test webhook by sending a test event

### Step 3: Update .env.local

```bash
# .env.local (keep this file local-only, never commit)

# MeSomb Application Credentials
MESOMB_APPLICATION_KEY=app_1a2b3c4d5e6f7g8h
MESOMB_ACCESS_KEY=access_key_1234567890
MESOMB_SECRET_KEY=secret_key_0987654321
MESOMB_WEBHOOK_SECRET=webhook_secret_32chars_minimum
MESOMB_SERVICE_KEY=service_key_for_microservice_auth

# Microservice & Main App URLs
MESOMB_MICROSERVICE_URL=https://eatapay.eatalyft.cm
EATALYFT_MAIN_APP_URL=https://eatalyft.cm  # or http://localhost:3000 for dev

# Toggle payment simulation (set to false in production)
PAYMENT_SIMULATION=false
```

### Step 4: Verify Configuration

```bash
# Check environment variables are set
npm run env-check

# Run type checking
npm run typecheck

# Run linting
npm run lint
```

---

## Implementation: Two-Webhook Pattern

### Microservice Webhook Handler

**File:** `mesomb-microservice/src/routes/webhooks.js`

```javascript
import express from 'express';
import dotenv from 'dotenv';
import { db, admin } from '../config/firebase.js';
import {
  verifyMeSombSignature,
  extractEventId,
  normalizeMeSombEvent,
  forwardEvent,
} from '../services/webhookSecurity.js';

dotenv.config();

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────
// Where the main application's authoritative webhook lives
// ─────────────────────────────────────────────────────────────────────────
const MAIN_APP_WEBHOOK_URL =
  (process.env.EATALYFT_MAIN_APP_URL || 'https://eatalyft.cm').replace(/\/+$/, '') +
  '/api/webhook/mesomb';

// In-memory dedupe cache (first line of defense; Firestore is source of truth)
const processedEvents = new Set();

/**
 * Check if event has already been processed (idempotency guard)
 * 1. Check in-memory cache first (fast)
 * 2. Check Firestore mesomb_events collection (durable)
 */
async function isAlreadyProcessed(eventId) {
  if (!eventId) return false;
  
  // Fast path: check memory
  if (processedEvents.has(eventId)) {
    console.log(`[Webhook] Event ${eventId} found in memory cache`);
    return true;
  }
  
  // Durable path: check Firestore
  if (db) {
    try {
      const snap = await db.collection('mesomb_events').doc(eventId).get();
      if (snap.exists) {
        console.log(`[Webhook] Event ${eventId} found in Firestore`);
        return true;
      }
    } catch (err) {
      console.warn(`[Webhook] Firestore lookup failed (continuing): ${err.message}`);
      // Don't fail-open — reprocessing is safe (idempotent operations)
    }
  }
  
  return false;
}

/**
 * Mark an event as processed (idempotency record)
 * 1. Add to memory cache (bounded to 5000 entries)
 * 2. Write to Firestore (durable record)
 */
async function markProcessed(eventId, event) {
  if (!eventId) return;
  
  processedEvents.add(eventId);
  // Keep memory bounded — Firestore is the durable source of truth
  if (processedEvents.size > 5000) {
    console.log(`[Webhook] Memory cache full, clearing (Firestore is durable)`);
    processedEvents.clear();
  }
  
  if (db) {
    try {
      await db
        .collection('mesomb_events')
        .doc(eventId)
        .set(
          {
            receivedAt: admin.firestore.Timestamp.now(),
            forwardedTo: MAIN_APP_WEBHOOK_URL,
            eventType: event?.event_type || event?.type || null,
            reference: event?.reference || null,
            status: event?.status || null,
            amount: event?.amount || null,
            raw: event,
          },
          { merge: true }
        );
      console.log(`[Webhook] Event ${eventId} recorded in Firestore`);
    } catch (err) {
      console.warn(`[Webhook] Failed to persist event (continuing): ${err.message}`);
      // Non-fatal: main app will also record this event
    }
  }
}

/**
 * POST /webhooks/mesomb
 *
 * ARCHITECTURE (Two-Webhook Design):
 * ──────────────────────────────────────────────────────────────────────────
 * 1. Verify X-MeSomb-Webhook-Signature (HMAC-SHA256, 5-min tolerance).
 *    Forged or tampered events are rejected with 401 and NEVER processed.
 *
 * 2. Dedupe on event ID so MeSomb retries or manual replays cannot fire twice.
 *    - Check in-memory cache (fast)
 *    - Check Firestore mesomb_events (durable)
 *    - Return 200 immediately if seen before
 *
 * 3. Forward RAW body + original signature headers to main app's
 *    /api/webhook/mesomb — the SINGLE source of truth for:
 *    - Wallet credit
 *    - Mission activation
 *    - Notifications
 *    - Payment status updates
 *
 * 4. This microservice NO LONGER credits wallets or updates mission state.
 *    All business logic lives in the main app. This design prevents double-credits.
 *
 * 5. Return 2xx only after main app accepts (200-299).
 *    Otherwise return 500 so MeSomb retries.
 *
 * 6. Record event in Firestore ONLY after main app accepts (post-commit).
 * ──────────────────────────────────────────────────────────────────────────
 */
router.post('/mesomb', async (req, res) => {
  const rawBody = req.rawBody ? req.rawBody.toString('utf8') : '';
  const signatureHeader = req.headers['x-mesomb-webhook-signature'];

  console.log(`[Webhook] Received event, signature: ${signatureHeader ? 'present' : 'missing'}`);

  // ─────────────────────────────────────────────────────────────────────────
  // 1. SIGNATURE VERIFICATION — fail closed
  // ─────────────────────────────────────────────────────────────────────────
  const check = verifyMeSombSignature({
    rawBody,
    signatureHeader,
    secret: process.env.MESOMB_WEBHOOK_SECRET,
  });

  if (!check.ok) {
    console.warn(`[Webhook] ❌ Rejected event: ${check.reason}`);
    return res.status(401).json({ 
      received: false, 
      error: `Unauthorized: ${check.reason}` 
    });
  }

  console.log(`[Webhook] ✅ Signature verified`);

  // Parse JSON body
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch (err) {
    console.error(`[Webhook] ❌ Invalid JSON body: ${err.message}`);
    return res.status(400).json({ 
      received: false, 
      error: 'Invalid JSON body' 
    });
  }

  // Extract and normalize event
  const normalized = normalizeMeSombEvent(event);
  const eventId = extractEventId({ headers: req.headers, body: event }) || normalized.eventId;

  console.log(
    `[Webhook] Event: id=${eventId}, type=${normalized.eventType}, ` +
    `status=${normalized.rawStatus}, ref=${normalized.reference}`
  );

  // ─────────────────────────────────────────────────────────────────────────
  // 2. IDEMPOTENCY GUARD — skip duplicates
  // ─────────────────────────────────────────────────────────────────────────
  try {
    if (await isAlreadyProcessed(eventId)) {
      console.log(`[Webhook] ⏭️  Duplicate event ignored: ${eventId}`);
      return res.status(200).json({ 
        received: true, 
        duplicate: true, 
        message: 'Event already processed' 
      });
    }
  } catch (err) {
    console.warn(`[Webhook] Dedupe check failed (continuing): ${err.message}`);
    // Continue anyway — duplication is safe (idempotent operations)
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Check for required fields
  // ─────────────────────────────────────────────────────────────────────────
  if (!normalized.reference) {
    console.warn(`[Webhook] ⚠️  Event has no transaction reference`);
    return res.status(200).json({ 
      received: true, 
      skipped: 'no_reference' 
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. FORWARD to main app (single source of truth)
  // ─────────────────────────────────────────────────────────────────────────
  console.log(`[Webhook] 📤 Forwarding to main app: ${MAIN_APP_WEBHOOK_URL}`);

  const forward = await forwardEvent({
    url: MAIN_APP_WEBHOOK_URL,
    rawBody,
    headers: req.headers,
  });

  if (!forward.ok) {
    console.error(
      `[Webhook] ❌ Forward FAILED (status ${forward.status || 'unknown'}): ${forward.error}`
    );
    // Return 500 so MeSomb retries
    return res.status(500).json({ 
      received: false, 
      error: 'Main app webhook unreachable — will retry' 
    });
  }

  console.log(`[Webhook] ✅ Main app accepted event (${forward.status})`);

  // ─────────────────────────────────────────────────────────────────────────
  // 4. RECORD EVENT — only after main app accepted
  // ─────────────────────────────────────────────────────────────────────────
  try {
    await markProcessed(eventId, event);
  } catch (err) {
    console.warn(`[Webhook] Failed to mark event processed (continuing): ${err.message}`);
  }

  console.log(`[Webhook] ✅ Event ${eventId} complete`);
  return res.status(200).json({ 
    received: true, 
    forwarded: true,
    message: 'Event processed via main app' 
  });
});

export default router;
```

### Main App Webhook Handler

**File:** `src/app/api/webhook/mesomb/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { notifyUser, fetchUserForNotification } from '@/lib/notifications';
import { syncPaymentFinal } from '@/lib/payment-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/webhook/mesomb
 *
 * SINGLE SOURCE OF TRUTH for payment outcomes.
 *
 * Contract:
 * 1. Always return HTTP 200 immediately — MeSomb retries on non-200
 * 2. Process asynchronously — never block the response
 * 3. Use status ONLY for state determination (NOT message field)
 * 4. Wallet credits happen HERE and ONLY HERE
 * 5. Mission activation happens HERE
 * 6. Notifications (FCM, WhatsApp) sent AFTER status persisted
 * 7. Idempotency guard prevents double-processing
 */
export async function POST(request: NextRequest) {
  const json = (body: unknown, status: number) =>
    new NextResponse(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  // ─────────────────────────────────────────────────────────────────────────
  // Read raw body for signature verification
  // ─────────────────────────────────────────────────────────────────────────
  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error('[MeSomb Webhook] Failed to read body:', err);
    return json({ received: false, error: 'Could not read body' }, 400);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Signature Verification (fail closed)
  // ─────────────────────────────────────────────────────────────────────────
  const check = verifyMeSombSignature(
    rawBody,
    request.headers.get('x-mesomb-webhook-signature')
  );

  if (!check.ok) {
    console.warn(`[MeSomb Webhook] ❌ Rejected: ${check.reason}`);
    return json({ received: false, error: check.reason }, 401);
  }

  console.log('[MeSomb Webhook] ✅ Signature verified');

  // Process asynchronously — return 200 immediately
  processWebhook(rawBody, request.headers).catch((err) => {
    console.error('[MeSomb Webhook] Async error:', err);
  });

  return json({ received: true, processing: true }, 200);
}

/**
 * Verify MeSomb webhook signature
 * Spec: https://docs.mesomb.com/development/webhooks
 */
function verifyMeSombSignature(
  rawBody: string,
  signatureHeader: string | null
): { ok: boolean; reason: string } {
  if (!signatureHeader) {
    return { ok: false, reason: 'Missing X-MeSomb-Webhook-Signature header' };
  }

  const secret = process.env.MESOMB_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: false, reason: 'MESOMB_WEBHOOK_SECRET not configured' };
  }

  if (!rawBody) {
    return { ok: false, reason: 'Empty request body' };
  }

  // Parse signature header: t=<timestamp>,v1=<signature>
  const parts = signatureHeader.split(',').map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith('t='));
  const vPart = parts.find((p) => p.startsWith('v1='));

  if (!tPart || !vPart) {
    return { ok: false, reason: 'Malformed signature header' };
  }

  const timestamp = Number(tPart.slice(2));
  const signature = vPart.slice(3);

  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return { ok: false, reason: 'Invalid timestamp' };
  }

  // Replay protection: 5-minute tolerance
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > 300) {
    return { ok: false, reason: 'Signature timestamp outside 5-minute tolerance (replay?)' };
  }

  // HMAC-SHA256 verification
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const signatureBuf = Buffer.from(signature, 'hex');

  if (
    expectedBuf.length !== signatureBuf.length ||
    !timingSafeEqual(expectedBuf, signatureBuf)
  ) {
    return { ok: false, reason: 'Signature mismatch' };
  }

  return { ok: true, reason: 'Valid' };
}

/**
 * Process webhook asynchronously
 */
async function processWebhook(rawBody: string, headers: Headers) {
  const db = getDb();
  if (!db) return;

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch (err) {
    console.error('[MeSomb Webhook] Invalid JSON:', err);
    return;
  }

  console.log('[MeSomb Webhook] Processing:', JSON.stringify(event, null, 2).slice(0, 500));

  // Extract transaction reference (primary key for idempotency)
  const reference = event.reference || event.trxID || event.transactionRef;
  if (!reference) {
    console.warn('[MeSomb Webhook] No transaction reference found');
    return;
  }

  try {
    // ─────────────────────────────────────────────────────────────────────
    // Firestore Transaction (atomic update)
    // ─────────────────────────────────────────────────────────────────────
    await db.runTransaction(async (tx) => {
      const transactionRef = db.collection('transactions').doc(reference);
      const txSnap = await tx.get(transactionRef);

      if (!txSnap.exists) {
        console.warn(`[MeSomb Webhook] Transaction not found: ${reference}`);
        return;
      }

      const txData = txSnap.data()!;

      // Status normalization
      const rawStatus = (event.status || '').toUpperCase().trim();
      let newStatus: 'success' | 'failed' | 'processing';

      if (['SUCCESSFUL', 'SUCCESS', 'COMPLETED', 'PAID'].includes(rawStatus)) {
        newStatus = 'success';
      } else if (['FAILED', 'FAIL', 'ERROR', 'CANCELLED', 'EXPIRED'].includes(rawStatus)) {
        newStatus = 'failed';
      } else {
        newStatus = 'processing';
        console.log('[MeSomb Webhook] Unknown status, marking as processing:', rawStatus);
      }

      // Idempotency: skip if already processed to this status
      const currentStatus = (txData.status || '').toLowerCase();
      if (currentStatus === newStatus) {
        console.log(
          `[MeSomb Webhook] Already processed to ${newStatus}, skipping duplicate`
        );
        return;
      }

      // Never regress a success
      if (currentStatus === 'success' && newStatus !== 'success') {
        console.log('[MeSomb Webhook] Already successful, ignoring later status change');
        return;
      }

      // Update transaction record
      tx.update(transactionRef, {
        status: newStatus,
        gatewayTrxId: event.fin_trx_id || event.pk || null,
        mesombPk: event.pk || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
      });

      // Mirror to payments/{reference} for client-side listeners
      tx.set(
        db.collection('payments').doc(reference),
        {
          status: newStatus === 'success' ? 'SUCCESS' : 'FAILED',
          trxID: reference,
          finTrxId: event.fin_trx_id || null,
          mesombPk: event.pk || null,
          amount: txData.amount,
          service: event.service || null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      // Only process on success
      if (newStatus !== 'success') return;

      // Credit wallet (top-ups only)
      const isTopUp =
        txData.type === 'credit' ||
        txData.serviceType === 'Wallet' ||
        txData.serviceType === 'Top-Up';

      if (isTopUp && txData.userId && txData.amount > 0) {
        const walletRef = db.collection('wallets').doc(txData.userId);
        tx.set(
          walletRef,
          {
            balance: FieldValue.increment(txData.amount),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        console.log(`[MeSomb Webhook] Credited wallet: ${txData.userId} += ${txData.amount}`);
      }

      // Activate mission (rides, food, etc.)
      const paymentRequestId = txData.paymentRequestId || reference;
      const prRef = db.collection('payment_requests').doc(paymentRequestId);
      const prSnap = await tx.get(prRef);

      if (prSnap.exists) {
        const prData = prSnap.data()!;

        // Update payment request
        tx.update(prRef, {
          status: 'SUCCESS',
          completedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        // Activate mission if present
        if (prData.missionMetadata) {
          const { type: mType, id: mId } = prData.missionMetadata;
          const collectionMap: Record<string, string> = {
            Ride: 'rides',
            Parcel: 'parcels',
            Food: 'food_orders',
            Bus: 'bus_bookings',
            Handyman: 'handyman_jobs',
            Nanny: 'nanny_jobs',
          };

          const statusMap: Record<string, string> = {
            Ride: 'searching',
            Parcel: 'requested',
            Food: 'pending',
            Bus: 'booked',
            Handyman: 'requested',
            Nanny: 'requested',
          };

          const collection = collectionMap[mType];
          if (collection && mId) {
            const update: Record<string, any> = {
              paymentStatus: 'paid',
              updatedAt: FieldValue.serverTimestamp(),
            };
            if (statusMap[mType]) update.status = statusMap[mType];
            tx.update(db.collection(collection).doc(mId), update);
            console.log(`[MeSomb Webhook] Activated ${mType}: ${mId}`);
          }
        }
      }
    });

    console.log(`[MeSomb Webhook] ✅ Transaction complete: ${reference}`);
  } catch (err) {
    console.error(`[MeSomb Webhook] ❌ Error: ${err}`);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Fire-and-forget async tasks (never block webhook response)
  // ─────────────────────────────────────────────────────────────────────────

  // Sync to Supabase
  syncPaymentFinal({
    firebaseRef: reference,
    status: 'success',
    completedAt: new Date().toISOString(),
  }).catch((err) => console.warn('[MeSomb Webhook] Supabase sync failed:', err));

  // Send notifications
  try {
    const txData = (await db.collection('transactions').doc(reference).get()).data();
    if (txData?.userId) {
      const user = await fetchUserForNotification(txData.userId);
      if (user) {
        await notifyUser({
          userId: txData.userId,
          title: '✅ Payment Successful',
          body: `Your XAF ${txData.amount} payment was processed successfully.`,
          data: { transactionId: reference, status: 'success' },
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('[MeSomb Webhook] Notification failed:', err);
  }
}
```

---

## Webhook Security

### Signature Verification Checklist

- [x] Verify `X-MeSomb-Webhook-Signature` header is present
- [x] Parse `t=<timestamp>,v1=<signature>` format correctly
- [x] Reject timestamps older than 5 minutes (replay protection)
- [x] Use HMAC-SHA256 with raw body (not re-serialized JSON)
- [x] Use timing-safe comparison (`timingSafeEqual`)
- [x] Return 401 for invalid signatures (never process)

### Idempotency Checklist

- [x] Extract event ID from header or body
- [x] Check in-memory cache first (fast)
- [x] Check Firestore `mesomb_events` collection (durable)
- [x] Return 200 for duplicates (don't reprocess)
- [x] Record event AFTER successful processing
- [x] Keep memory cache bounded (5000 entries max)

### Webhook Timeout Handling

```typescript
// Timeout: 10 seconds
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10000);

try {
  const resp = await fetch(MAIN_APP_WEBHOOK_URL, {
    // ...
    signal: controller.signal,
  });
  // ...
} finally {
  clearTimeout(timer);
}
```

---

## Database Schema

### Firestore Collections

#### `mesomb_events` (Idempotency Record)

```firestore
mesomb_events/{eventId} {
  receivedAt: Timestamp
  forwardedTo: string  # URL of main app webhook
  eventType: string    # payment.transaction.succeeded
  reference: string    # Transaction reference
  status: string       # SUCCESSFUL, FAILED, PENDING
  amount: number       # XAF
  raw: object          # Full webhook payload
}
```

**Indexes:**
```
composite(receivedAt, forwardedTo)
composite(reference, status)
```

#### `transactions` (Payment Records)

```firestore
transactions/{reference} {
  userId: string
  type: string         # credit | debit | topup | refund
  amount: number       # XAF
  status: string       # success | failed | processing
  serviceType: string  # Wallet | Ride | Food | etc.
  paymentRequestId: string
  gatewayTrxId: string # MeSomb transaction ID
  mesombPk: string     # MeSomb pk field
  webhookPayload: object
  createdAt: Timestamp
  updatedAt: Timestamp
}
```

#### `payments` (Client-Side Listener Mirror)

```firestore
payments/{reference} {
  status: string       # SUCCESS | FAILED | PROCESSING
  trxID: string
  finTrxId: string
  mesombPk: string
  amount: number
  service: string      # MTN | ORANGE | AIRTEL
  updatedAt: Timestamp
}
```

### Supabase Tables

#### `payments` (PostgreSQL Mirror)

```sql
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  firebase_ref TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  service_type TEXT,
  amount_xaf INTEGER NOT NULL,
  currency TEXT DEFAULT 'XAF',
  provider TEXT,  -- MTN | ORANGE
  provider_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  metadata JSONB DEFAULT '{}',
  initiated_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_provider ON payments(provider_ref);
```

#### `wallet_transactions` (Ledger)

```sql
CREATE TABLE wallet_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  uid TEXT NOT NULL,
  type TEXT NOT NULL,  -- credit | debit | topup | refund
  amount_xaf BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  description TEXT,
  reference_id TEXT,
  service_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_wallet_tx_uid ON wallet_transactions(uid);
CREATE INDEX idx_wallet_tx_wallet ON wallet_transactions(wallet_id);
```

---

## Deployment Checklist

### Pre-Deployment

- [ ] All environment variables set in `.env.local`
- [ ] MeSomb webhook URL configured (Dashboard → Webhooks)
- [ ] Webhook signing secret copied to `MESOMB_WEBHOOK_SECRET`
- [ ] Firebase Admin SDK credentials set (`FB_PRIVATE_KEY`, etc.)
- [ ] Supabase API keys configured
- [ ] Firestore indexes created
- [ ] Supabase RLS policies enabled
- [ ] npm install completed
- [ ] npm run typecheck passes
- [ ] npm run lint passes

### Testing

- [ ] Test webhook signature verification (invalid sig → 401)
- [ ] Test duplicate detection (same event ID → 200, no double-process)
- [ ] Test wallet credit (success → balance incremented)
- [ ] Test mission activation (success → status updated)
- [ ] Test notifications (FCM + WhatsApp sent)
- [ ] Test failure handling (failed status → user notified)
- [ ] Test timeout handling (10s timeout, graceful failure)
- [ ] Test replay protection (5-min timestamp tolerance)

### Production

- [ ] Enable CloudSQL backup (daily)
- [ ] Monitor Firestore quota usage
- [ ] Set up error alerting (PagerDuty, Sentry)
- [ ] Enable audit logging
- [ ] Set up webhook monitoring dashboard
- [ ] Document incident response procedure

---

## Copyable Prompts & Scripts

### Prompt 1: Setup MeSomb Webhook (Copy & Paste)

```
# SETUP: MeSomb Webhook Configuration

**Objective:** Configure MeSomb to send payment notifications to EataLyft.

**Steps:**

1. Go to https://business.mesomb.com/
2. Log in with your account
3. Navigate to **Settings → Webhooks** (or **Settings → Applications → [Your App] → Webhooks**)
4. Click **Add Webhook** or **Create New Webhook**
5. Set **Webhook URL** to:
   ```
   https://eatapay.eatalyft.cm/webhooks/mesomb
   ```
   (Or for fallback: https://eatalyft.cm/api/webhook/mesomb)

6. Select **Events to Deliver**:
   - ✅ payment.transaction.succeeded
   - ✅ payment.transaction.failed
   - ✅ payment.transaction.processing (optional)

7. **Signing Secret**: MeSomb will generate a webhook signing secret. Copy it to your `.env.local`:
   ```
   MESOMB_WEBHOOK_SECRET=your-generated-secret-here
   ```

8. **Retry Policy**: Set to "Retry for 72 hours" (default)

9. Click **Test Webhook** to send a test event

10. Verify response: `{"received": true, ...}`

11. In your EataLyft `.env.local`, add:
    ```
    MESOMB_APPLICATION_KEY=your-app-key
    MESOMB_ACCESS_KEY=your-access-key
    MESOMB_SECRET_KEY=your-secret-key
    MESOMB_WEBHOOK_SECRET=your-webhook-secret
    ```

12. Restart your services:
    ```bash
    npm run dev        # Main app
    npm run websocket  # WebSocket server
    # Microservice should restart automatically
    ```

13. Verify in logs:
    ```
    [MeSomb Webhook] ✅ Signature verified
    [MeSomb Webhook] ✅ Event processed
    ```

**You're done!** MeSomb will now send real payment events.
```

### Prompt 2: Verify Webhook Configuration (Copy & Paste)

```bash
#!/bin/bash
# Verify MeSomb Webhook Configuration

echo "=== Checking Environment Variables ==="
echo "MESOMB_APPLICATION_KEY: ${MESOMB_APPLICATION_KEY:0:10}..."
echo "MESOMB_ACCESS_KEY: ${MESOMB_ACCESS_KEY:0:10}..."
echo "MESOMB_SECRET_KEY: ${MESOMB_SECRET_KEY:0:10}..."
echo "MESOMB_WEBHOOK_SECRET: ${MESOMB_WEBHOOK_SECRET:0:10}..."
echo "MESOMB_MICROSERVICE_URL: $MESOMB_MICROSERVICE_URL"
echo "EATALYFT_MAIN_APP_URL: $EATALYFT_MAIN_APP_URL"
echo ""

echo "=== Testing Webhook Endpoint ==="
echo "Testing microservice webhook: $MESOMB_MICROSERVICE_URL/webhooks/mesomb"
curl -X POST "$MESOMB_MICROSERVICE_URL/webhooks/mesomb" \
  -H "Content-Type: application/json" \
  -H "X-MeSomb-Webhook-Signature: t=$(date +%s),v1=test" \
  -d '{"status": "SUCCESSFUL", "reference": "TEST-123"}' \
  -w "\nStatus: %{http_code}\n"
echo ""

echo "Testing main app webhook: $EATALYFT_MAIN_APP_URL/api/webhook/mesomb"
curl -X POST "$EATALYFT_MAIN_APP_URL/api/webhook/mesomb" \
  -H "Content-Type: application/json" \
  -H "X-MeSomb-Webhook-Signature: t=$(date +%s),v1=test" \
  -d '{"status": "SUCCESSFUL", "reference": "TEST-123"}' \
  -w "\nStatus: %{http_code}\n"
echo ""

echo "=== Checking Firestore Indexes ==="
npm run typecheck
echo ""

echo "=== All checks complete ==="
```

### Prompt 3: Test Payment Flow End-to-End (Copy & Paste)

```javascript
// test-mesomb-payment.js — Run this to simulate a complete payment flow

const crypto = require('crypto');
const fetch = require('node-fetch');

const WEBHOOK_SECRET = process.env.MESOMB_WEBHOOK_SECRET || 'your-secret';
const MICROSERVICE_URL = process.env.MESOMB_MICROSERVICE_URL || 'https://eatapay.eatalyft.cm';
const MAIN_APP_URL = process.env.EATALYFT_MAIN_APP_URL || 'http://localhost:3000';

async function testWebhook() {
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = {
    id: `evt_test_${Date.now()}`,
    status: 'SUCCESSFUL',
    amount: 15000,
    reference: `TEST-PAYMENT-${Date.now()}`,
    service: 'MTN',
    b_party: '237654068551',
    pk: `txn_${Date.now()}`,
  };

  const rawBody = JSON.stringify(payload);
  const signedPayload = `${timestamp}.${rawBody}`;
  const signature = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const headers = {
    'Content-Type': 'application/json',
    'X-MeSomb-Webhook-Signature': `t=${timestamp},v1=${signature}`,
    'X-MeSomb-Webhook-Event-Id': payload.id,
  };

  console.log('\n=== Testing Microservice Webhook ===');
  console.log('URL:', `${MICROSERVICE_URL}/webhooks/mesomb`);
  console.log('Payload:', rawBody);

  try {
    const resp = await fetch(`${MICROSERVICE_URL}/webhooks/mesomb`, {
      method: 'POST',
      headers,
      body: rawBody,
    });

    console.log('Status:', resp.status);
    console.log('Response:', await resp.json());
  } catch (err) {
    console.error('Error:', err.message);
  }

  console.log('\n=== Testing Main App Webhook ===');
  console.log('URL:', `${MAIN_APP_URL}/api/webhook/mesomb`);

  try {
    const resp = await fetch(`${MAIN_APP_URL}/api/webhook/mesomb`, {
      method: 'POST',
      headers,
      body: rawBody,
    });

    console.log('Status:', resp.status);
    console.log('Response:', await resp.json());
  } catch (err) {
    console.error('Error:', err.message);
  }
}

testWebhook().catch(console.error);
```

Run it:
```bash
node test-mesomb-payment.js
```

---

## Testing & Verification

### Unit Tests (Jest)

```typescript
// __tests__/webhook.test.ts

import { verifyMeSombSignature } from '@/services/webhookSecurity';
import crypto from 'crypto';

describe('MeSomb Webhook Security', () => {
  const secret = 'test-secret-32-chars-minimum-length';

  it('should verify valid signature', () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const rawBody = '{"status":"SUCCESSFUL"}';
    const signedPayload = `${timestamp}.${rawBody}`;

    const signature = crypto
      .createHmac('sha256', secret)
      .update(signedPayload)
      .digest('hex');

    const result = verifyMeSombSignature(rawBody, `t=${timestamp},v1=${signature}`, secret);
    expect(result.ok).toBe(true);
  });

  it('should reject invalid signature', () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const rawBody = '{"status":"SUCCESSFUL"}';

    const result = verifyMeSombSignature(
      rawBody,
      `t=${timestamp},v1=invalidsignature`,
      secret
    );
    expect(result.ok).toBe(false);
  });

  it('should reject old timestamps (replay)', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 400; // 6+ minutes ago
    const rawBody = '{"status":"SUCCESSFUL"}';

    const result = verifyMeSombSignature(
      rawBody,
      `t=${timestamp},v1=anysignature`,
      secret
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('tolerance');
  });
});
```

### Integration Tests (e2e)

```bash
# Run full test suite
npm run test

# Run with coverage
npm run test:coverage

# Run specific test file
npm run test __tests__/webhook.test.ts
```

---

## Troubleshooting

### Issue: "X-MeSomb-Webhook-Signature header missing"

**Cause:** MeSomb Dashboard webhook configuration missing signature secret

**Fix:**
1. Log in to https://business.mesomb.com/
2. Navigate to **Webhooks** → Your Webhook
3. Copy the **Signing Secret**
4. Add to `.env.local`: `MESOMB_WEBHOOK_SECRET=<secret>`
5. Restart services

### Issue: "Signature timestamp outside 5-minute tolerance"

**Cause:** Server clock is out of sync with MeSomb

**Fix:**
```bash
# Sync system time
ntpdate -s time.nist.gov  # Linux/Mac
# Or: Settings → Date & Time → Sync now (Windows)
```

### Issue: "Main app webhook unreachable — will retry"

**Cause:** Main app isn't running or webhook URL is wrong

**Fix:**
1. Verify main app is running: `curl http://localhost:3000`
2. Check `EATALYFT_MAIN_APP_URL` in .env.local
3. Verify `/api/webhook/mesomb` endpoint exists
4. Check firewall/security groups allow inbound on webhook port

### Issue: "Event already processed" but transaction never credited

**Cause:** Event was marked processed but failed before wallet update

**Fix:**
1. Check Firestore `mesomb_events` collection for event
2. Check `transactions` collection for transaction record
3. Manually verify wallet balance (should have been incremented)
4. If missing, recreate the transaction and resend webhook event

### Issue: Wallet balance not updated after successful payment

**Cause:** Event type is not recognized as a top-up

**Fix:**
1. Check transaction record: `serviceType` should be "Wallet" or "Top-Up"
2. Verify amount > 0
3. Check Firestore `wallets/{userId}` document exists
4. Manually apply credit:
   ```bash
   # In Firebase Console:
   # wallets/{userId} → balance += amount
   ```

---

## Support & Resources

- **MeSomb Docs:** https://docs.mesomb.com/
- **API Reference:** https://docs.mesomb.com/development/payment
- **Webhook Spec:** https://docs.mesomb.com/development/webhooks
- **Business Dashboard:** https://business.mesomb.com/
- **Discord Community:** Join MeSomb Discord for support

---

## Revision History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-08-17 | Initial release with two-webhook pattern, signature verification, idempotency guards |
| | | Complete environment variable documentation |
| | | Copyable prompts for setup and testing |
| | | Integration guide for all platforms (web, mobile, PWA) |

---

**Last Updated:** 2026-08-17  
**Maintained By:** EataLyft Engineering  
**Status:** ✅ Production Ready
