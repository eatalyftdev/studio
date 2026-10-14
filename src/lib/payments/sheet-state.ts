'use client';

/**
 * PaymentSheet open-state broadcast.
 *
 * Floating prompts (PWA install card, cookie banner) subscribe via
 * `usePaymentSheetOpen()` and hide while a payment sheet is open, so the
 * sheet is the only thing competing for attention. Body scroll locking is
 * owned by the radix dialog; this store only controls prompt visibility.
 */
import { useSyncExternalStore } from 'react';

/** localStorage key for a pending payment (ref + attempt key only — never PII). Cleared on logout. */
export const PENDING_PAYMENT_KEY = 'eatalyft:pending-payment';

let open = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function setPaymentSheetOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  emit();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function getSnapshot(): boolean {
  return open;
}

export function usePaymentSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
