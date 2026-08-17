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

// Where the main application's authoritative webhook lives.
const MAIN_APP_WEBHOOK_URL =
  (process.env.EATALYFT_MAIN_APP_URL || 'https://eatalyft.cm').replace(/\/+$/, '') +
  '/api/webhook/mesomb';

// In-memory dedupe cache (first line of defense; Firestore is the source of truth).
const processedEvents = new Set();

async function isAlreadyProcessed(eventId) {
  if (!eventId) return false;
  if (processedEvents.has(eventId)) return true;
  if (db) {
    const snap = await db.collection('mesomb_events').doc(eventId).get();
    if (snap.exists) return true;
  }
  return false;
}

async function markProcessed(eventId, event) {
  if (!eventId) return;
  processedEvents.add(eventId);
  // Keep memory bounded — Firestore remains the durable record.
  if (processedEvents.size > 5000) processedEvents.clear();
  if (db) {
    await db
      .collection('mesomb_events')
      .doc(eventId)
      .set(
        {
          receivedAt: admin.firestore.Timestamp.now(),
          forwardedTo: MAIN_APP_WEBHOOK_URL,
          eventType: event?.event_type || event?.type || null,
          reference: event?.reference || null,
          raw: event,
        },
        { merge: true }
      )
      .catch((err) => console.warn('[Webhook] Could not persist event id (continuing):', err.message));
  }
}

/**
 * POST /webhooks/mesomb
 *
 * ARCHITECTURE (resolved two-webhook design):
 * ──────────────────────────────────────────────────────────────────────────────
 * 1. Verify the X-MeSomb-Webhook-Signature (HMAC-SHA256, 5-min tolerance).
 *    Forged or tampered events are rejected with 401 and NEVER processed.
 * 2. Dedupe on the event id (X-MeSomb-Webhook-Event-Id / body.id) so MeSomb
 *    retries or manual replays cannot double-fire.
 * 3. Forward the RAW body + original signature headers to the main app's
 *    /api/webhook/mesomb — the SINGLE source of truth (wallet credit, mission
 *    activation, notifications, idempotency).
 * 4. This service no longer writes wallet balances or transaction statuses
 *    itself — that direct credit is what allowed double-crediting.
 * 5. Return 2xx only after the main app accepted the event; otherwise return
 *    500 so MeSomb retries.
 * ──────────────────────────────────────────────────────────────────────────────
 */
router.post('/mesomb', async (req, res) => {
  const rawBody = req.rawBody ? req.rawBody.toString('utf8') : '';
  const signatureHeader = req.headers['x-mesomb-webhook-signature'];

  // 1. SIGNATURE VERIFICATION — fail closed.
  const check = verifyMeSombSignature({
    rawBody,
    signatureHeader,
    secret: process.env.MESOMB_WEBHOOK_SECRET,
  });
  if (!check.ok) {
    console.warn(`[Webhook] Rejected event: ${check.reason}`);
    return res.status(401).json({ error: `Unauthorized webhook: ${check.reason}` });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch (err) {
    console.error('[Webhook] Invalid JSON body:', err.message);
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const normalized = normalizeMeSombEvent(event);
  const eventId = extractEventId({ headers: req.headers, body: event }) || normalized.reference;
  console.log(
    `[Webhook] Verified MeSomb event id=${eventId} type=${normalized.eventType} ` +
      `status=${normalized.rawStatus || 'n/a'} ref=${normalized.reference}`
  );

  // 2. IDEMPOTENCY — skip events we already forwarded.
  try {
    if (await isAlreadyProcessed(eventId)) {
      console.log(`[Webhook] Duplicate event ignored (already processed): ${eventId}`);
      return res.status(200).json({ received: true, duplicate: true });
    }
  } catch (err) {
    console.warn('[Webhook] Dedupe check failed (continuing):', err.message);
  }

  // Nothing actionable? Acknowledge so MeSomb stops retrying.
  if (!normalized.reference) {
    console.warn(`[Webhook] Event has no transaction reference — acking without forward: ${eventId || 'unknown'}`);
    return res.status(200).json({ received: true, skipped: 'no reference' });
  }

  // 3. FORWARD to the main app (single source of truth). Synchronous with a
  //    timeout: the main app answers 200 immediately and processes async, so
  //    this is fast. On failure return 500 so MeSomb retries.
  const forward = await forwardEvent({
    url: MAIN_APP_WEBHOOK_URL,
    rawBody,
    headers: req.headers,
  });

  if (!forward.ok) {
    console.error(`[Webhook] Forward to main app FAILED (${forward.status || 'error'}): ${forward.error}`);
    return res.status(500).json({ error: 'Main app webhook unreachable — retry' });
  }

  // 4. Record the event id ONLY after the main app accepted it.
  await markProcessed(eventId, event).catch((err) =>
    console.warn('[Webhook] Failed to mark event processed:', err.message)
  );

  console.log(`[Webhook] Forwarded event ${eventId} → ${MAIN_APP_WEBHOOK_URL} (${forward.status})`);
  return res.status(200).json({ received: true });
});

export default router;
