'use client';

/**
 * Shared overlay-open counter driving `body[data-sheet-open]`.
 * The dock, floating prompts and keyboard guards hide while ANY sheet,
 * dialog or drawer is open. Reference-counted so nested overlays work;
 * released on unmount and on route change (consumers tie into their own
 * open state). Replaces the PaymentSheet-local boolean toggle.
 */
import * as React from 'react';

let count = 0;

function sync() {
  if (typeof document === 'undefined') return;
  if (count > 0) document.body.setAttribute('data-sheet-open', '');
  else document.body.removeAttribute('data-sheet-open');
}

/** Acquire a lock; call the release fn on close/unmount. */
export function acquireSheetLock(): () => void {
  count += 1;
  sync();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    count = Math.max(0, count - 1);
    sync();
  };
}

/** React binding: hold the lock while `active` is true. */
export function useSheetLock(active: boolean): void {
  React.useEffect(() => {
    if (!active) return;
    return acquireSheetLock();
  }, [active]);
}

/** Test-only introspection. */
export function __sheetLockCountForTests(): number {
  return count;
}
