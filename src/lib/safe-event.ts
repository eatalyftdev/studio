/**
 * @fileOverview Feature-detected event-listener helpers.
 *
 * Every helper returns a disposer and is a no-op when the target is missing, so
 * callers can use the cleanup unconditionally in a `useEffect` return. That
 * matters for optional browser APIs — `visualViewport`, `navigator.serviceWorker`,
 * `MediaQueryList.addEventListener` — where the receiver can genuinely be
 * `undefined`, and reading `.addEventListener` off it throws
 *
 *     TypeError: Cannot read properties of undefined (reading 'addEventListener')
 */

/**
 * Attaches a listener to `target` if it exists, returning a disposer that is
 * always safe to call. Detaching uses the same `options` value so
 * `passive`/`capture` listeners are actually removed.
 */
export function safeAddEventListener(
  target: EventTarget | null | undefined,
  type: string,
  handler: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions,
): () => void {
  if (!target || typeof target.addEventListener !== 'function') return () => {};

  target.addEventListener(type, handler, options);

  return () => {
    if (typeof target.removeEventListener === 'function') {
      target.removeEventListener(type, handler, options as boolean);
    }
  };
}

/**
 * Subscribes to a `MediaQueryList` across old and new Safari.
 *
 * `MediaQueryList.addEventListener` is undefined on Safari < 14, which throws
 * "mql.addEventListener is not a function". Those versions only expose the
 * deprecated `addListener`/`removeListener` pair.
 */
export function safeMediaQueryListener(
  mql: MediaQueryList | null | undefined,
  handler: () => void,
): () => void {
  if (!mql) return () => {};

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }

  if (typeof mql.addListener === 'function') {
    mql.addListener(handler);
    return () => mql.removeListener(handler);
  }

  return () => {};
}

/**
 * Resolves an element from a selector without assuming it exists.
 * Returns `null` when there is no document or no match, so callers can pass
 * the result straight into `safeAddEventListener`.
 */
export function querySelectorSafe<T extends Element>(
  selector: string,
  doc?: Document | null,
): T | null {
  const d = doc ?? (typeof document === 'undefined' ? null : document);
  return (d?.querySelector?.(selector) as T | undefined) ?? null;
}