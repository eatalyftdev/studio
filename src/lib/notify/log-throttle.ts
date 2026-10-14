/**
 * Per-instance log throttle for hot polling routes.
 *
 * Every open tab polls /api/notifications, so an outage would otherwise log
 * thousands of identical lines per hour. This emits at most one warning per
 * window (default 60s) per server instance.
 */

const windows = new Map<string, number>();

export function logThrottled(key: string, windowMs: number, emit: () => void): boolean {
  const now = Date.now();
  if (now - (windows.get(key) ?? 0) < windowMs) return false;
  windows.set(key, now);
  emit();
  return true;
}

/** Test-only reset for throttle windows. */
export function __resetLogThrottleForTests(key?: string): void {
  if (key) windows.delete(key);
  else windows.clear();
}
