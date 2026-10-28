/** eSIM Webhook Receiver (ITEM 1.4)
 *  Basic auth with host client id/secret in constant time,
 *  all 7 event types, idempotency table, replay protection.
 *  Boxo → host: POST /api/boxo/webhook
 *  Header: Authorization: Basic <base64 hostapp_client_id:hostapp_client_secret>
 *  Body: JSON with event_type, event_id, payload, external_source_payment_id
 *  Returns: 200 { code: "SUCCESS" }
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { loadBoxoConfig } from '@/lib/boxo/config';
import { boxoWebhookEvents } from '@/lib/boxo/db';
import { boxoOrderPaymentService } from '@/lib/boxo/order-payments';
import { markSimActivated, markSimExpired, notifyDataZero, notifyDataLow } from '@/lib/boxo/service-order';
import { serviceOrderDeps } from '@/lib/boxo';
import { logger } from '@/lib/server-logger';

export default async function handler(request: NextRequest) {
  // ── 1. Basic auth in constant time ────────────────────────────────────────
  const authHeader = request.headers.get('authorization') || '';
  const creds = Buffer.from(authHeader.replace('Basic ', ''), 'base64').toString('utf8');
  const expectedId = process.env.BOXO_CLIENT_ID ?? '';
  const expectedSecret = process.env.BOXO_CLIENT_SECRET ?? '';

  // Constant-time comparison to avoid timing attacks
  const idMatch = timingSafeEqual(
    Buffer.from(creds.split(':')[0] || '', 'utf8'),
    Buffer.from(expectedId, 'utf8'),
  );
  const secretMatch = timingSafeEqual(
    Buffer.from(creds.split(':')[1] || '', 'utf8'),
    Buffer.from(expectedSecret, 'utf8'),
  );
  if (!idMatch || !secretMatch) {
    logger.warn('[boxo/webhook] invalid basic auth', { extra: { header: authHeader.substring(0, 20) } });
    return new Response('Unauthorized', { status: 401 });
  }

  // ── 2. HMAC signature verification ────────────────────────────────────────
  const rawBody = await request.text();
  const signature = request.headers.get('x-boxo-signature') || '';
  const webhookSecret = process.env.BOXO_WEBHOOK_SECRET ?? '';

  if (!webhookSecret || !signature) {
    logger.warn('[boxo/webhook] missing webhook secret or signature');
    return new Response('Forbidden', { status: 403 });
  }

  const expectedSig = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  if (!timingSafeEqual(Buffer.from(expectedSig, 'utf8'), Buffer.from(signature, 'utf8'))) {
    logger.warn('[boxo/webhook] invalid signature');
    return new Response('Forbidden', { status: 403 });
  }

  // ── 3. Parse payload and check idempotency ─────────────────────────────────
  let payload: {
    event_id: string;
    event_type: string;
    external_source_payment_id?: string;
    [key: string]: unknown;
  } | null = null;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    logger.warn('[boxo/webhook] invalid json payload');
    return new Response('Bad Request', { status: 400 });
  }

  const { event_id, event_type, external_source_payment_id } = payload!;
  if (!event_id || !event_type) {
    logger.warn('[boxo/webhook] missing event_id or event_type');
    return new Response('Bad Request', { status: 400 });
  }

  // Replay protection: check if event already processed
  const existing = await boxoWebhookEvents.getByEventId(event_id);
  if (existing) {
    // Already processed - return success idempotently
    logger.info('[boxo/webhook] duplicate event ignored', { extra: { event_id } });
    return new Response(JSON.stringify({ code: 'SUCCESS' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Record the event in the idempotency ledger
  await boxoWebhookEvents.create({
    event_id,
    event_type,
    payload: payload as Record<string, unknown>,
    received_at: new Date(),
  });

  // ── 4. Process event based on type ────────────────────────────────────────
  try {
    switch (event_type) {
      case 'order.completed': {
        const paymentId = external_source_payment_id;
        if (paymentId) {
          await boxoOrderPaymentService.markPaid(paymentId);
        }
        logger.info('[boxo/webhook] order.completed', { extra: { event_id, paymentId } });
        break;
      }
      case 'order.failed': {
        const paymentId = external_source_payment_id;
        if (paymentId) {
          await boxoOrderPaymentService.markFailed(paymentId, 'Order failed');
        }
        logger.info('[boxo/webhook] order.failed', { extra: { event_id, paymentId } });
        break;
      }
      case 'order.expired': {
        const paymentId = external_source_payment_id;
        if (paymentId) {
          await boxoOrderPaymentService.markExpired(paymentId);
        }
        logger.info('[boxo/webhook] order.expired', { extra: { event_id, paymentId } });
        break;
      }
      case 'sim.activated': {
        const simId = external_source_payment_id;
        if (simId) {
          await markSimActivated(serviceOrderDeps(), simId);
        }
        logger.info('[boxo/webhook] sim.activated', { extra: { event_id, simId } });
        break;
      }
      case 'sim.expired': {
        const simId = external_source_payment_id;
        if (simId) {
          await markSimExpired(serviceOrderDeps(), simId);
        }
        logger.info('[boxo/webhook] sim.expired', { extra: { event_id, simId } });
        break;
      }
      case 'sim.data_zero': {
        const simId = external_source_payment_id;
        if (simId) {
          await notifyDataZero(serviceOrderDeps(), simId);
        }
        logger.info('[boxo/webhook] sim.data_zero', { extra: { event_id, simId } });
        break;
      }
      case 'sim.data_low': {
        const simId = external_source_payment_id;
        if (simId) {
          await notifyDataLow(serviceOrderDeps(), simId);
        }
        logger.info('[boxo/webhook] sim.data_low', { extra: { event_id, simId } });
        break;
      }
      default:
        logger.warn('[boxo/webhook] unknown event type', { extra: { event_type } });
        // Still return success to avoid Boxo retry storms
    }
  } catch (err) {
    logger.error('[boxo/webhook] processing error', {
      extra: { event_id, event_type, error: err instanceof Error ? err.message : String(err) },
    });
    // Don't return error - we've already recorded the event for idempotency
    // Boxo will retry, but we'll ignore duplicates
  }

  // ── 5. Return success ─────────────────────────────────────────────────────
  return new Response(JSON.stringify({ code: 'SUCCESS' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}