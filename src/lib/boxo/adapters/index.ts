// ─── MiniappAdapter interface ────────────────────────────────────────────────
// Each EataLyft miniapp category (esim, hotels, billpay, games, giftcards)
// implements this contract so the Boxo payment/event bridge can route to it
// without the bridge knowing the category's internals.
//
// The interface is intentionally narrow: the bridge only needs to know how to
// 1. resolve a trusted order intent (amount/currency/user) from a miniapp order id,
// 2. confirm/settle a payment after the provider verifies the charge,
// 3. record a service-side side effect (fulfilment, failure, expiry),
// 4. map a provider event type to a canonical service state.
//
// Adapters are stateless; all state lives in the BoxoOrderStore injected via
// `deps.store`. Adapters may import other EataLyft modules (Firestore, email,
// Fapshi) lazily so the interface remains unit-testable with a mock store.

import type { BoxoOrderIntentInput } from '../boxo.schemas';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord, BoxoOrderStore } from '../boxo.order.store';
import type { BoxoPaymentStatus } from '../boxo.types';

/** Canonical service states shared across all miniapp categories. */
export type MiniappServiceState =
  | 'pending'
  | 'confirmed'
  | 'paying'
  | 'paid'
  | 'fulfilled'
  | 'failed'
  | 'expired'
  | 'canceled'
  | 'refunded';

/** Result of resolving an intent: either a trusted record or a rejection. */
export type MiniappIntentResolution =
  | {
      ok: true;
      intent: BoxoOrderIntentRecord;
    }
  | {
      ok: false;
      reason: string;
      code: 'ORDER_NOT_FOUND' | 'USER_MISMATCH' | 'AMOUNT_MISMATCH' | 'INVALID_ORDER_DATA';
    };

/**
 * Per-category adapter. Implementations live in
 * `src/lib/boxo/adapters/<category>.ts`.
 */
export interface MiniappAdapter {
  /** Canonical category key (matches `miniappAppIds` in boxo.config). */
  readonly category: string;

  /** Human-readable label for logs and admin alerts. */
  readonly label: string;

  /**
   * Resolve a trusted order intent for a miniapp order id.
   * Called by `createOrderPayment` when Boxo relays a checkout.
   * The adapter MUST re-derive amount/currency/user from its own records —
   * it must never trust values in the Boxo request body.
   */
  resolveIntent(
    store: BoxoOrderStore,
    input: BoxoOrderIntentInput,
    uid: string,
  ): Promise<MiniappIntentResolution>;

  /**
   * Called when our payment provider confirms a charge. The adapter records
   * the category-specific side effects (e.g. provision an eSIM, issue a hotel
   * voucher, create a bill-payment batch). Returns the canonical service state.
   */
  confirmPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    providerRef: string,
  ): Promise<{ state: MiniappServiceState; failReason?: string }>;

  /**
   * Called when the provider reports the order failed/expired/cancelled.
   * The adapter records the category-specific side effects (release inventory,
   * cancel a hotel reservation, etc.). Returns the canonical service state.
   */
  failPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    reason: string,
  ): Promise<MiniappServiceState>;

  /**
   * Called when the provider fulfils the order (e.g. eSIM activated, hotel
   * booking confirmed). Maps to a canonical service state.
   */
  fulfilPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    details?: Record<string, unknown>,
  ): Promise<MiniappServiceState>;

  /**
   * Map a provider event type to a canonical service state. Unknown event
   * types return `null` so the bridge can log + alert instead of guessing.
   */
  mapProviderEvent(eventType: string): MiniappServiceState | null;
}

/** Registry of category → adapter. Populated by importing each adapter. */
const adapters = new Map<string, MiniappAdapter>();

export function registerAdapter(adapter: MiniappAdapter): void {
  if (adapters.has(adapter.category)) {
    throw new Error(`[boxo] duplicate adapter for category '${adapter.category}'`);
  }
  adapters.set(adapter.category, adapter);
}

export function getAdapter(category: string): MiniappAdapter | undefined {
  return adapters.get(category);
}

export function listAdapters(): string[] {
  return Array.from(adapters.keys()).sort();
}

// ── Register built-in adapters ─────────────────────────────────────────────
// Importing this module registers every category adapter. Keep this list in
// sync with `miniappAppIds` in boxo.config.ts.
import { esimAdapter } from './esim';
import { hotelsAdapter } from './hotels';
import { billpayAdapter } from './billpay';
import { gamesAdapter } from './games';

registerAdapter(esimAdapter);
registerAdapter(hotelsAdapter);
registerAdapter(billpayAdapter);
registerAdapter(gamesAdapter);

/** Resolve an intent via the category adapter, falling back to a generic
 *  trusted-intent lookup when no adapter is registered (backward compat). */
export async function resolveCategoryIntent(
  category: string,
  store: BoxoOrderStore,
  input: BoxoOrderIntentInput,
  uid: string,
): Promise<MiniappIntentResolution> {
  const adapter = getAdapter(category);
  if (!adapter) {
    // No adapter: trust the intent the host already created via createOrderIntent.
    const { intentDocId } = await import('../boxo.order.service');
    const id = intentDocId(input.miniappOrderId, uid);
    const existing = await store.getIntent(id);
    if (!existing) return { ok: false, reason: 'No adapter and no intent', code: 'ORDER_NOT_FOUND' };
    if (existing.uid !== uid) return { ok: false, reason: 'User mismatch', code: 'USER_MISMATCH' };
    return { ok: true, intent: existing };
  }
  return adapter.resolveIntent(store, input, uid);
}