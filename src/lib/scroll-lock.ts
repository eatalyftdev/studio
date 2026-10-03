/**
 * @fileOverview Central body-scroll-lock registry.
 *
 * The nav drawer used to lock scroll with the body-fixed pattern inline:
 *
 *     const prevOverflow = document.body.style.overflow;  // captured in closure
 *     document.body.style.position = 'fixed';             // lock
 *     return () => { restoreFromClosure };                // ONLY way out
 *
 * If anything throws before that cleanup runs — or React unmounts the subtree
 * without running it (error boundary swap, unhandled rejection during init) —
 * the body keeps `position: fixed` and the page is permanently unscrollable
 * and unclickable. The captured state dies with the closure, so nothing else
 * can undo it.
 *
 * This registry keeps the snapshot outside the closure so `releaseAll` can
 * restore the body from anywhere, including the global error handlers.
 *
 * Also clears the scroll lock Radix Dialogs install via `react-remove-scroll`,
 * which injects `<style data-radix-scroll-lock>` into <head>.
 */

interface BodySnapshot {
  overflow: string;
  position: string;
  top: string;
  width: string;
  scrollY: number;
}

/** Owners of the current lock. The lock is released only when all are gone. */
const owners = new Set<string>();

/** Pre-lock body state. Survives component unmounts by design. */
let snapshot: BodySnapshot | null = null;

/** Test seams: default to the real globals, overridden in unit tests. */
function resolveDoc(doc?: Document | null): Document | null {
  if (doc !== undefined) return doc;
  return typeof document === 'undefined' ? null : document;
}

function resolveWin(win?: Window | null): Window | null {
  if (win !== undefined) return win;
  return typeof window === 'undefined' ? null : window;
}

function capture(body: HTMLElement, win: Window | null): BodySnapshot {
  return {
    overflow: body.style.overflow,
    position: body.style.position,
    top: body.style.top,
    width: body.style.width,
    scrollY: win ? win.scrollY : 0,
  };
}

function applyLock(body: HTMLElement, snap: BodySnapshot): void {
  body.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `${-snap.scrollY}px`;
  body.style.width = '100%';
}

/**
 * Restores the body to its pre-lock state and clears any third-party lock.
 * Safe to call when nothing is locked, and safe to call repeatedly — the
 * global error handlers invoke it on every failure.
 */
export function releaseAllScrollLocks(doc?: Document | null, win?: Window | null): void {
  const d = resolveDoc(doc);
  const w = resolveWin(win);

  if (d) {
    // Radix Dialog / react-remove-scroll inject a stylesheet that pins the
    // body. Removing it is required when the dialog's cleanup never ran.
    d.querySelectorAll?.('style[data-radix-scroll-lock], style[data-scroll-lock]')
      ?.forEach?.((el) => el.remove());
    d.body?.removeAttribute?.('data-scroll-locked');
    d.documentElement?.classList?.remove('overflow-hidden');
  }

  const body = d?.body;
  if (body && snapshot) {
    body.style.overflow = snapshot.overflow;
    body.style.position = snapshot.position;
    body.style.top = snapshot.top;
    body.style.width = snapshot.width;
    w?.scrollTo?.(0, snapshot.scrollY);
  }

  owners.clear();
  snapshot = null;
}

/** True when a lock is currently held. Exposed for tests and diagnostics. */
export function isScrollLocked(): boolean {
  return owners.size > 0;
}

/**
 * Locks body scroll while `key` is held. Re-entrant for the same key: a second
 * acquire from the same owner does not double-lock or lose the snapshot.
 */
export function acquireScrollLock(key: string, doc?: Document | null, win?: Window | null): void {
  const d = resolveDoc(doc);
  const body = d?.body;
  if (!body || owners.has(key)) return;

  const w = resolveWin(win);
  if (owners.size === 0) {
    snapshot = capture(body, w);
    applyLock(body, snapshot);
  }
  owners.add(key);
}

/** Releases the lock held by `key`. No-op if that key never locked. */
export function releaseScrollLock(key: string, doc?: Document | null, win?: Window | null): void {
  if (!owners.delete(key)) return;
  if (owners.size > 0) return;
  releaseAllScrollLocks(doc, win);
}