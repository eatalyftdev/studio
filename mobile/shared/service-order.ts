/**
 * mobile/shared/service-order.ts — Unified two-layer ServiceOrder state machine.
 *
 * Every Boxo mini-app category (eSIM, bill payments, gift cards, hotels,
 * games) shares the SAME lifecycle on the host side. This module is the
 * single source of truth for:
 *   1. The payment layer states (in_process → paid | failed | cancelled)
 *   2. The service-fulfilment layer states (pending → fulfilled | failed | expired | refunded)
 *   3. The allowed transitions between them (a state machine, not a free-form field)
 *   4. Localised (EN/FR) status labels for every terminal state
 *
 * The webhook handler in src/lib/boxo dispatches provider events through
 * `transition()`; adapters in src/lib/boxo/adapters/ record category-specific
 * side effects inside the same transaction.
 */

// ── Payment layer states ────────────────────────────────────────────────────

export type PaymentState =
  | 'in_process'
  | 'paid'
  | 'failed'
  | 'cancelled';

// ── Service-fulfilment layer states ─────────────────────────────────────────

export type ServiceState =
  | 'pending'
  | 'fulfilled'
  | 'failed'
  | 'expired'
  | 'refunded';

// ── Combined state ──────────────────────────────────────────────────────────

export interface ServiceOrderState {
  payment: PaymentState;
  service: ServiceState;
}

// ── Allowed transitions ─────────────────────────────────────────────────────
// Each entry is (fromPayment, fromService) → (toPayment, toService). A missing
// entry means the transition is illegal and `transition()` throws.

const TRANSITIONS: Record<string, ServiceOrderState> = {
  // Initial
  'in_process|pending': { payment: 'in_process', service: 'pending' },

  // Payment layer
  'in_process|pending|paid': { payment: 'paid', service: 'pending' },
  'in_process|pending|failed': { payment: 'failed', service: 'failed' },
  'in_process|pending|cancelled': { payment: 'cancelled', service: 'failed' },

  // Service layer (only valid once payment is settled)
  'paid|pending|fulfilled': { payment: 'paid', service: 'fulfilled' },
  'paid|pending|failed': { payment: 'paid', service: 'failed' },
  'paid|pending|expired': { payment: 'paid', service: 'expired' },
  'paid|pending|refunded': { payment: 'paid', service: 'refunded' },
  'paid|fulfilled|refunded': { payment: 'paid', service: 'refunded' },
  'paid|failed|refunded': { payment: 'paid', service: 'refunded' },
  'paid|expired|refunded': { payment: 'paid', service: 'refunded' },
};

function key(from: ServiceOrderState, toPayment: PaymentState, toService: ServiceState): string {
  return `${from.payment}|${from.service}|${toPayment}|${toService}`;
}

/**
 * Transition the service order to a new state. Throws if the transition is
 * not in the allow-list (prevents silent data corruption from out-of-order
 * webhooks).
 */
export function transition(
  from: ServiceOrderState,
  toPayment: PaymentState,
  toService: ServiceState,
): ServiceOrderState {
  const k = key(from, toPayment, toService);
  const next = TRANSITIONS[k];
  if (!next) {
    throw new Error(
      `Illegal ServiceOrder transition: ${from.payment}|${from.service} → ${toPayment}|${toService}`,
    );
  }
  return next;
}

// ── Localised labels ────────────────────────────────────────────────────────

const LABELS: Record<PaymentState | ServiceState, { en: string; fr: string }> = {
  in_process: { en: 'Processing', fr: 'En cours' },
  paid: { en: 'Paid', fr: 'Payé' },
  failed: { en: 'Failed', fr: 'Échoué' },
  cancelled: { en: 'Cancelled', fr: 'Annulé' },
  pending: { en: 'Pending', fr: 'En attente' },
  fulfilled: { en: 'Fulfilled', fr: 'Exécuté' },
  expired: { en: 'Expired', fr: 'Expiré' },
  refunded: { en: 'Refunded', fr: 'Remboursé' },
};

export function labelPayment(state: PaymentState, locale: 'en' | 'fr' = 'en'): string {
  return LABELS[state]?.[locale] ?? state;
}

export function labelService(state: ServiceState, locale: 'en' | 'fr' = 'en'): string {
  return LABELS[state]?.[locale] ?? state;
}

export function labelOrder(state: ServiceOrderState, locale: 'en' | 'fr' = 'en'): string {
  return `${labelPayment(state.payment, locale)} / ${labelService(state.service, locale)}`;
}

// ── Provider event → canonical state mapping ────────────────────────────────
// Shared across all category adapters. Unknown events return null so the
// webhook handler can log + alert instead of guessing.

export function mapProviderEvent(
  eventType: string,
  paid: boolean,
): { payment: PaymentState; service: ServiceState } | null {
  switch (eventType) {
    case 'order.completed':
      // Fulfilment event — only valid once we have marked the payment paid.
      if (!paid) return null;
      return { payment: 'paid', service: 'fulfilled' };
    case 'order.failed':
      return { payment: 'failed', service: 'failed' };
    case 'order.expired':
      return { payment: paid ? 'paid' : 'in_process', service: 'expired' };
    case 'order.cancelled':
      return { payment: 'cancelled', service: 'failed' };
    default:
      return null;
  }
}