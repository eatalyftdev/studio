/**
 * EataLyft Payments — Spec-surface gateways (Phase 2).
 *
 * Implements the platform interface:
 *   { name; isHealthy(); initiatePayment(); verifyPayment();
 *     handleWebhook(); initiateTransfer(); verifyTransfer(); }
 * for NotchPayProvider and MeSombProvider, built on the existing adapter
 * seam (providers/notchpay.ts + mesomb.ts) so behavior stays identical and
 * the router/admin console get the spec surface.
 *
 * Server-only (uses node:crypto + service-role Supabase). Never import from
 * client components.
 *
 * Notch Pay facts (verified against developer.notchpay.co, NOT guessed):
 *  - Webhook header: `x-notch-signature` = HMAC-SHA256 hex of the RAW JSON
 *    body, keyed with the webhook hash key (sandbox test_hash vs live_hash).
 *  - Transfers: POST https://api.notchpay.co/transfers
 *    {amount, currency, channel, reference, description, beneficiary_data},
 *    auth = `Authorization: <public key>` + `X-Grant: <private key>`.
 *  - Verify payment:  GET /payments/{reference} (202 retrieved / 401 / 404).
 *  - Verify transfer: GET /transfers/{reference} (202 / 401 / 403 / 404).
 */
import { createHash } from 'node:crypto';
import { notchpayProvider } from './notchpay';
import { mesombProvider } from './mesomb';
import { verifyMeSombSignature, extractWebhookEventId } from '../webhook';
import {
  retrievePayment,
  retrieveTransfer,
  sendTransfer,
  isNotchConfigured,
  parseNotchEvent,
} from '@/lib/notchpay-service';
import { isMeSombConfigured } from '@/lib/mesomb-service';
import type {
  GatewayProvider,
  PaymentProviderInitInput,
  PaymentProviderResult,
  TransferInstruction,
  TransferResult,
  WebhookHandleResult,
} from '../types';

const HEALTH_PROBE_TIMEOUT_MS = 6_000;

function mapToTransferStatus(
  s: string | null | undefined
): 'PENDING' | 'SUCCESS' | 'FAILED' {
  const v = (s || '').toLowerCase();
  if (v === 'success') return 'SUCCESS';
  if (v === 'failed') return 'FAILED';
  return 'PENDING';
}

function notchChannelForTransfer(channel: string, fallback: string): string {
  const c = (channel || '').toLowerCase().trim();
  if (c === 'cm.mtn' || c === 'mtn' || c === 'cm.mobile' || c === 'momo') return 'cm.mtn';
  if (c === 'cm.orange' || c === 'orange') return 'cm.orange';
  return fallback;
}

function mesombServiceForChannel(channel: string): 'MTN' | 'ORANGE' {
  const c = (channel || '').toLowerCase();
  return c.includes('orange') ? 'ORANGE' : 'MTN';
}

function eventIdFallback(provider: string, rawBody: string): string {
  const h = createHash('sha256').update(rawBody, 'utf8').digest('hex');
  return `body:${h}`;
}

/**
 * Idempotency insert into gateway_webhook_events (NOT the legacy MeSomb-era
 * webhook_events table, whose global-UNIQUE event_id shape is incompatible
 * with per-provider dedup). Returns true when this event id was already seen
 * (replay → caller must no-op). Never throws.
 */
async function isDuplicateEvent(
  provider: string,
  eventId: string,
  internalReference: string | null,
  rawBody: string
): Promise<boolean> {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return false; // No DB: Firestore notchpay_events/mesomb_events remain the dedup net.
    let payload: unknown = null;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      payload = { raw: rawBody.slice(0, 4000) };
    }
    const { error } = await sb.from('gateway_webhook_events').insert({
      provider,
      event_id: eventId,
      internal_reference: internalReference,
      payload,
      status: 'received',
    });
    if (error && (error.code === '23505' || /duplicate|unique/i.test(error.message || ''))) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function probeNotchReachability(): Promise<boolean> {
  const base = (process.env.NOTCHPAY_API_BASE || 'https://api.notchpay.co').replace(/\/$/, '');
  const pub = process.env.NOTCHPAY_PUBLIC_KEY || '';
  if (!pub) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), HEALTH_PROBE_TIMEOUT_MS);
  try {
    // Documented behavior (retrieve-a-payment): 202 retrieved, 401 bad keys,
    // 404 unknown reference. A 404 to a probe ref proves reachability + valid
    // auth without moving money; anything else is not "healthy".
    const res = await fetch(
      `${base}/payments/zz-health-probe-${Date.now()}`,
      {
        method: 'GET',
        headers: { Authorization: pub, 'User-Agent': 'EataLyft-HealthProbe/1.0' },
        signal: ctl.signal,
      }
    );
    return res.status === 404 || res.status === 202;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// ── Notch Pay (primary) ──────────────────────────────────────────────────────

export const notchpayGateway: GatewayProvider = {
  name: 'notchpay',

  isHealthy: async () => {
    if (!isNotchConfigured()) return false;
    return probeNotchReachability();
  },

  initiatePayment: (input: PaymentProviderInitInput) => notchpayProvider.initiate(input),

  verifyPayment: async (reference: string): Promise<PaymentProviderResult> => {
    const r = await retrievePayment(reference);
    if (!r.ok) {
      return { success: false, error: 'CHECK_FAILED', message: 'Status check failed', reference };
    }
    return {
      success: true,
      providerRef: ((r.transaction as { reference?: string }).reference as string) || reference,
      reference,
      status: mapToTransferStatus(r.status) === 'SUCCESS' ? 'SUCCESS' : mapToTransferStatus(r.status) === 'FAILED' ? 'FAILED' : 'PENDING',
      raw: r.raw,
    };
  },

  handleWebhook: async (rawBody: string, headers: Headers): Promise<WebhookHandleResult> => {
    const check = notchpayProvider.verifyWebhook
      ? notchpayProvider.verifyWebhook(rawBody, headers)
      : { ok: false, reason: 'verifier missing', rawBody };
    if (!check.ok) return { accepted: false, duplicate: false, reason: check.reason };
    const parsed = parseNotchEvent(rawBody);
    const eventId = parsed?.eventId || eventIdFallback('notchpay', rawBody);
    const duplicate = await isDuplicateEvent('notchpay', eventId, parsed?.trxID ?? null, rawBody);
    return { accepted: true, duplicate, reference: parsed?.trxID ?? null, reason: duplicate ? 'duplicate' : 'ok' };
  },

  initiateTransfer: async (t: TransferInstruction): Promise<TransferResult> => {
    const r = await sendTransfer({
      trxID: t.reference,
      amount: Math.round(t.amount),
      currency: t.currency || 'XAF',
      channel: notchChannelForTransfer(t.channel, 'cm.mtn'),
      name: t.recipientName,
      phone: t.destinationNumber,
      description: t.description || `Withdrawal ${t.reference}`,
    });
    const ref = ((r.transfer as { reference?: string }).reference as string) || null;
    return {
      success: r.ok,
      providerRef: ref,
      reference: t.reference,
      status: mapToTransferStatus(r.status),
      message: r.ok ? 'Transfer initiated.' : 'Transfer rejected by provider.',
      error: r.ok ? undefined : 'TRANSFER_FAILED',
      raw: r.raw,
    };
  },

  verifyTransfer: async (providerRef: string): Promise<TransferResult> => {
    const r = await retrieveTransfer(providerRef);
    if (!r.ok) {
      return { success: false, providerRef, reference: providerRef, status: 'PENDING', error: 'CHECK_FAILED' };
    }
    return {
      success: true,
      providerRef,
      reference: providerRef,
      status: mapToTransferStatus(r.status),
      raw: r.raw,
    };
  },
};

// ── MeSomb (fallback) ────────────────────────────────────────────────────────

export const mesombGateway: GatewayProvider = {
  name: 'mesomb',

  // MeSomb exposes no cheap authenticated probe that moves no money, so
  // health = keys configured (provider-layer circuit state is applied by the
  // router on top). Documented limitation, revisited if MeSomb adds one.
  isHealthy: async () => {
    try {
      return isMeSombConfigured();
    } catch {
      return false;
    }
  },

  initiatePayment: (input: PaymentProviderInitInput) => mesombProvider.initiate(input),

  verifyPayment: async (reference: string): Promise<PaymentProviderResult> => {
    if (!mesombProvider.check) {
      return { success: false, error: 'CHECK_FAILED', message: 'No check hook', reference };
    }
    return mesombProvider.check(reference);
  },

  handleWebhook: async (rawBody: string, headers: Headers): Promise<WebhookHandleResult> => {
    const sig = headers.get('x-mesomb-webhook-signature') || headers.get('X-MeSomb-Webhook-Signature');
    const check = verifyMeSombSignature(rawBody, sig);
    if (!check.ok) return { accepted: false, duplicate: false, reason: check.reason };
    let ref: string | null = null;
    try {
      const body = JSON.parse(rawBody) as { reference?: string; trxID?: string };
      ref = body.trxID || body.reference || null;
    } catch {
      ref = null;
    }
    const eventId = extractWebhookEventId(headers) || eventIdFallback('mesomb', rawBody);
    const duplicate = await isDuplicateEvent('mesomb', eventId, ref, rawBody);
    return { accepted: true, duplicate, reference: ref, reason: duplicate ? 'duplicate' : 'ok' };
  },

  initiateTransfer: async (t: TransferInstruction): Promise<TransferResult> => {
    if (!mesombProvider.deposit) {
      return { success: false, reference: t.reference, status: 'FAILED', error: 'UNSUPPORTED_SERVICE' };
    }
    const r = await mesombProvider.deposit({
      phone: t.destinationNumber,
      amount: Math.round(t.amount),
      service: mesombServiceForChannel(t.channel),
      type: 'Withdrawal',
      userId: t.reference,
      reference: t.reference,
    });
    return {
      success: r.success,
      providerRef: r.providerRef || null,
      reference: t.reference,
      status: r.status || 'PENDING',
      message: r.message,
      error: r.error,
      raw: r.raw,
    };
  },

  verifyTransfer: async (providerRef: string): Promise<TransferResult> => {
    if (!mesombProvider.check) {
      return { success: false, providerRef, reference: providerRef, status: 'PENDING', error: 'CHECK_FAILED' };
    }
    const r = await mesombProvider.check(providerRef);
    return {
      success: r.success,
      providerRef,
      reference: providerRef,
      status: r.status || 'PENDING',
      message: r.message,
      error: r.error,
      raw: r.raw,
    };
  },
};

export function gatewayFor(name: string): GatewayProvider | undefined {
  if (name === 'notchpay') return notchpayGateway;
  if (name === 'mesomb') return mesombGateway;
  return undefined;
}
